import Link from "next/link";
import { PageHeader, Section } from "@/components/ui";
import { ActivityTable } from "@/components/ActivityTable";
import { RangeFilter } from "@/components/RangeFilter";
import { Icon } from "@/components/Icon";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere, prospectScopeWhere } from "@/lib/scope";
import { OPP_STAGES } from "@/lib/opportunity";
import { formatINR, resolveRange } from "@/lib/format";
import { teamActivity } from "@/server/metrics";

type Row = { label: string; total: number; won: number; potential: number };

function GroupTable({ rows, first, valueLabel = "Potential" }: { rows: Row[]; first: string; valueLabel?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead><tr><th className="th">{first}</th><th className="th text-right">Count</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th><th className="th text-right">{valueLabel}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && <tr><td className="td text-slate-400" colSpan={5}>No data</td></tr>}
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="td">{r.label}</td>
              <td className="td text-right tabular-nums">{r.total}</td>
              <td className="td text-right tabular-nums">{r.won}</td>
              <td className="td text-right tabular-nums">{r.total ? `${Math.round((r.won / r.total) * 100)}%` : "—"}</td>
              <td className="td text-right tabular-nums">{formatINR(r.potential)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CountTable({ rows, first }: { rows: [string, number][]; first: string }) {
  const total = rows.reduce((a, r) => a + r[1], 0);
  return (
    <table className="min-w-full text-sm">
      <thead><tr><th className="th">{first}</th><th className="th text-right">Count</th><th className="th text-right">Share</th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.length === 0 && <tr><td className="td text-slate-400" colSpan={3}>No data</td></tr>}
        {rows.map(([k, v]) => <tr key={k}><td className="td">{k}</td><td className="td text-right tabular-nums">{v}</td><td className="td text-right tabular-nums">{total ? `${Math.round((v / total) * 100)}%` : "—"}</td></tr>)}
      </tbody>
    </table>
  );
}

function group<T>(items: T[], key: (t: T) => string[], won: (t: T) => boolean, value: (t: T) => number): Row[] {
  const m = new Map<string, Row>();
  for (const it of items)
    for (const label of key(it)) {
      const r = m.get(label) ?? { label, total: 0, won: 0, potential: 0 };
      r.total++; if (won(it)) r.won++; r.potential += value(it);
      m.set(label, r);
    }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

const tally = (vals: (string | null)[]) => {
  const m = new Map<string, number>();
  for (const v of vals) m.set(v ?? "Not set", (m.get(v ?? "Not set") ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string }> }) {
  await requirePermission("reports.view");
  const params = await searchParams;
  const tab = params.tab ?? "activity";
  const range = resolveRange(params, "month");
  const { user, scopeUser, teamIds } = await getScope();
  const dl = (entity: string) => `/api/export/${entity}?from=${range.from}&to=${range.to}`;
  const canExport = can(user.role, "data.export");
  const tabs = [["activity", "Team activity"], ["pipeline", "Schools & conversion"], ["opportunities", "Opportunities & revenue"], ["visits", "Visits & meetings"]];

  let body: React.ReactNode = null;
  if (tab === "activity") {
    const ids = can(user.role, "prospects.viewAll")
      ? (await prisma.user.findMany({ where: { isActive: true }, select: { id: true } })).map((u) => u.id)
      : teamIds;
    const rows = (await teamActivity(ids, range.start, range.end)).filter((r) => r.role !== "MANAGEMENT" && r.role !== "SUPER_ADMIN" && r.role !== "CRM_ADMIN");
    body = <Section title="Activity by salesperson" actions={canExport && <a href={dl("activity")} className="text-xs font-medium text-brand-600">Download CSV</a>}><ActivityTable rows={rows} from={range.from} to={range.to} /></Section>;
  }

  if (tab === "pipeline") {
    const prospects = await prisma.prospect.findMany({
      where: { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] },
      select: {
        state: true, city: true, createdAt: true, estimatedPotential: true, stage: { select: { name: true, isWon: true, order: true } },
        assignedTo: { select: { name: true } }, leadSource: { select: { name: true } }, channel: { select: { name: true } },
        programmes: { select: { programme: { select: { name: true } } } },
      },
    });
    const created = prospects.filter((p) => p.createdAt >= range.start && p.createdAt <= range.end).length;
    const g = (k: (p: (typeof prospects)[number]) => string[]) => group(prospects, k, (p) => p.stage.isWon, (p) => p.estimatedPotential ?? 0);
    const stages = await prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } });
    const reached = (order: number) => prospects.filter((p) => p.stage.order >= order && !["Lost", "Not Interested", "On Hold"].includes(p.stage.name)).length;
    body = (
      <>
        <p className="mb-4 text-sm text-slate-600">{prospects.length} schools in scope (current snapshot). {created} added between {range.from} and {range.to}.
          {canExport && <> <a href={dl("prospects")} className="font-medium text-brand-600">Download schools CSV</a></>}</p>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Conversion funnel (schools at or beyond each stage)">
            <ul className="space-y-2">
              {stages.filter((s) => !["Lost", "Not Interested", "On Hold"].includes(s.name)).map((s) => {
                const n = reached(s.order);
                return (
                  <li key={s.id} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-3 text-sm">
                    <span className="truncate text-slate-600">{s.name}</span>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${prospects.length ? (n / prospects.length) * 100 : 0}%` }} /></div>
                    <span className="text-right tabular-nums">{n}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="By salesperson"><GroupTable first="Salesperson" rows={g((p) => [p.assignedTo?.name ?? "Unassigned"])} /></Section>
          <Section title="By state"><GroupTable first="State" rows={g((p) => [p.state ?? "Not set"])} /></Section>
          <Section title="By city"><GroupTable first="City" rows={g((p) => [p.city ?? "Not set"])} /></Section>
          <Section title="By lead source"><GroupTable first="Lead source" rows={g((p) => [p.leadSource?.name ?? "Not set"])} /></Section>
          <Section title="By channel"><GroupTable first="Channel" rows={g((p) => [p.channel?.name ?? "Not set"])} /></Section>
          <Section title="By programme interest"><GroupTable first="Programme" rows={g((p) => p.programmes.map((x) => x.programme.name))} /></Section>
        </div>
      </>
    );
  }

  if (tab === "opportunities") {
    const opps = await prisma.opportunity.findMany({
      where: { AND: [activityScopeWhere(scopeUser, teamIds, "ownerId"), { OR: [{ createdAt: { gte: range.start, lte: range.end } }, { closedAt: { gte: range.start, lte: range.end } }, { stage: { notIn: ["Won", "Lost"] } }] }] },
      include: { owner: { select: { name: true } }, prospect: { select: { state: true } }, lines: { include: { programme: { select: { name: true } } } } },
    });
    const wonIn = opps.filter((o) => o.stage === "Won" && o.closedAt && o.closedAt >= range.start && o.closedAt <= range.end);
    const lostIn = opps.filter((o) => o.stage === "Lost" && o.closedAt && o.closedAt >= range.start && o.closedAt <= range.end);
    const progRows = new Map<string, Row>();
    for (const o of opps) for (const l of o.lines) {
      const r = progRows.get(l.programme.name) ?? { label: l.programme.name, total: 0, won: 0, potential: 0 };
      r.total++; if (o.stage === "Won") r.won++; r.potential += l.amount; progRows.set(l.programme.name, r);
    }
    body = (
      <>
        <p className="mb-4 text-sm text-slate-600">Open deals plus deals created or closed in the period. Won {formatINR(wonIn.reduce((a, o) => a + o.amount, 0))} ({wonIn.length}) and lost {lostIn.length} between {range.from} and {range.to}.
          {canExport && <> <a href={dl("opportunities")} className="font-medium text-brand-600">Download CSV</a></>}</p>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="By stage"><GroupTable first="Stage" valueLabel="Value" rows={OPP_STAGES.map((s) => { const xs = opps.filter((o) => o.stage === s.name); return { label: s.name, total: xs.length, won: s.won ? xs.length : 0, potential: xs.reduce((a, o) => a + o.amount, 0) }; })} /></Section>
          <Section title="By programme"><GroupTable first="Programme" valueLabel="Value" rows={[...progRows.values()].sort((a, b) => b.potential - a.potential)} /></Section>
          <Section title="By owner"><GroupTable first="Owner" valueLabel="Value" rows={group(opps, (o) => [o.owner.name], (o) => o.stage === "Won", (o) => o.amount)} /></Section>
          <Section title="By state"><GroupTable first="State" valueLabel="Value" rows={group(opps, (o) => [o.prospect.state ?? "Not set"], (o) => o.stage === "Won", (o) => o.amount)} /></Section>
          <Section title="Lost reasons (period)"><CountTable first="Reason" rows={tally(lostIn.map((o) => o.lostReason))} /></Section>
        </div>
      </>
    );
  }

  if (tab === "visits") {
    const [visits, meetings] = await Promise.all([
      prisma.visit.findMany({ where: { AND: [activityScopeWhere(scopeUser, teamIds, "userId"), { visitDate: { gte: range.start, lte: range.end } }] }, select: { visitType: true, outcome: true, checkInLat: true, prospect: { select: { city: true } } } }),
      prisma.meeting.findMany({ where: { AND: [activityScopeWhere(scopeUser, teamIds, "ownerId"), { scheduledAt: { gte: range.start, lte: range.end } }] }, select: { meetingType: true, status: true, outcome: true, mode: true } }),
    ]);
    body = (
      <>
        <p className="mb-4 text-sm text-slate-600">{visits.length} visits ({visits.filter((v) => v.checkInLat != null).length} GPS-verified) and {meetings.length} meetings between {range.from} and {range.to}.
          {canExport && <> <a href={dl("visits")} className="font-medium text-brand-600">Visits CSV</a> · <a href={dl("meetings")} className="font-medium text-brand-600">Meetings CSV</a> · <a href={dl("followups")} className="font-medium text-brand-600">Follow-ups CSV</a></>}</p>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Visits by outcome"><CountTable first="Outcome" rows={tally(visits.map((v) => v.outcome))} /></Section>
          <Section title="Visits by type"><CountTable first="Type" rows={tally(visits.map((v) => v.visitType))} /></Section>
          <Section title="Visits by city"><CountTable first="City" rows={tally(visits.map((v) => v.prospect.city))} /></Section>
          <Section title="Meetings by status"><CountTable first="Status" rows={tally(meetings.map((m) => m.status))} /></Section>
          <Section title="Meetings by type"><CountTable first="Type" rows={tally(meetings.map((m) => m.meetingType))} /></Section>
          <Section title="Meeting outcomes"><CountTable first="Outcome" rows={tally(meetings.filter((m) => m.status === "Completed").map((m) => m.outcome))} /></Section>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Reports & Analytics" actions={canExport && <Link href="/import-export" className="btn-secondary"><Icon name="download" /> All exports</Link>} />
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm sm:inline-flex">
        {tabs.map(([k, label]) => <Link key={k} href={`?tab=${k}&from=${range.from}&to=${range.to}`} className={`whitespace-nowrap rounded-md px-3 py-1.5 ${tab === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>)}
      </div>
      <RangeFilter basePath="/reports" from={range.from} to={range.to} extra={{ tab }} />
      {body}
    </>
  );
}
