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
import { KIND_MEETING, KIND_VISIT } from "@/lib/constants";
import { BarList, ColumnChart, Funnel, Kpi, SplitBar } from "@/components/Charts";
import { OverviewTab } from "@/components/reports/Overview";
import { SegmentsTab } from "@/components/reports/Segments";
import { QualityTab } from "@/components/reports/Quality";
import { WorkshopsTab } from "@/components/reports/Workshops";
import { compactINR, scopes, type ReportContext } from "@/components/reports/context";
import { TypeTabs } from "@/components/ui";
import { ACCOUNT_TYPE_PLURALS, typeParam } from "@/lib/account-type";
import { signedStats, studentsByRow, studentsByStage, avgPerStudent } from "@/lib/won-details";
import { bucketByMonth, dealStats, followUpDiscipline, funnelReach, lastMonths, pct, stageDurations } from "@/lib/analytics";

type Row = { label: string; total: number; won: number; potential: number };

function GroupTable({ rows, first, valueLabel = "Potential" }: { rows: Row[]; first: string; valueLabel?: string }) {
  return (
    <div className="scroll-x overflow-x-auto">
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

function StudentTable({ rows, first }: { rows: { key: string; label: string; students: number; deals?: number }[]; first: string }) {
  const total = rows.reduce((a, r) => a + r.students, 0);
  return (
    <div className="scroll-x overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead><tr><th className="th">{first}</th>{rows.some((r) => r.deals != null) && <th className="th text-right">Deals</th>}<th className="th text-right">Students</th><th className="th text-right">Share</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && <tr><td className="td text-slate-400" colSpan={4}>No signed students in this period</td></tr>}
          {rows.map((r) => (
            <tr key={r.key}><td className="td">{r.label}</td>{r.deals != null && <td className="td text-right tabular-nums">{r.deals}</td>}<td className="td text-right tabular-nums">{r.students.toLocaleString("en-IN")}</td><td className="td text-right tabular-nums">{total ? `${Math.round((r.students / total) * 100)}%` : "—"}</td></tr>
          ))}
          {rows.length > 1 && <tr className="font-semibold"><td className="td">Total</td>{rows.some((r) => r.deals != null) && <td className="td" />}<td className="td text-right tabular-nums">{total.toLocaleString("en-IN")}</td><td className="td" /></tr>}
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

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string; type?: string }> }) {
  await requirePermission("reports.view");
  const params = await searchParams;
  const tab = params.tab ?? "overview";
  const range = resolveRange(params, "month");
  const { user, scopeUser, teamIds } = await getScope();
  const accountType = typeParam(params.type);
  const dl = (entity: string) => `/api/export/${entity}?from=${range.from}&to=${range.to}${accountType ? `&type=${accountType}` : ""}`;
  const canExport = can(user.role, "data.export");
  const tabs = [
    ["overview", "Overview"], ["activity", "Team activity"], ["pipeline", "Funnel & conversion"], ["segments", "Segments"],
    ["opportunities", "Opportunities & revenue"], ["visits", "Visits, meetings & follow-ups"], ["workshops", "Workshops"], ["quality", "Data quality"],
  ];
  const ctx: ReportContext = { scopeUser, teamIds, range, canExport, dl, accountType };
  const sc = scopes(ctx);
  const noun = accountType ? ACCOUNT_TYPE_PLURALS[accountType].toLowerCase() : "schools and institutes";

  let body: React.ReactNode = null;
  if (tab === "overview") body = <OverviewTab ctx={ctx} />;
  if (tab === "segments") body = <SegmentsTab ctx={ctx} />;
  if (tab === "quality") body = <QualityTab ctx={ctx} />;
  if (tab === "workshops") body = <WorkshopsTab ctx={ctx} />;
  if (tab === "activity") {
    const ids = can(user.role, "prospects.viewAll")
      ? (await prisma.user.findMany({ where: { isActive: true }, select: { id: true } })).map((u) => u.id)
      : teamIds;
    const rows = (await teamActivity(ids, range.start, range.end)).filter((r) => r.role !== "MANAGEMENT" && r.role !== "SUPER_ADMIN" && r.role !== "CRM_ADMIN");
    body = <Section title="Activity by salesperson" actions={canExport && <a href={dl("activity")} className="text-xs font-medium text-brand-600">Download CSV</a>}><ActivityTable rows={rows} from={range.from} to={range.to} /></Section>;
  }

  if (tab === "pipeline") {
    const prospects = await prisma.prospect.findMany({
      where: sc.prospects,
      select: {
        id: true, schoolName: true, accountType: true, stageId: true, stageChangedAt: true,
        state: true, city: true, district: true, createdAt: true, estimatedPotential: true, stage: { select: { name: true, isWon: true, isClosed: true, order: true } },
        assignedTo: { select: { name: true } }, leadSource: { select: { name: true } }, channel: { select: { name: true } },
        programmes: { select: { programme: { select: { name: true } } } },
      },
    });
    const created = prospects.filter((p) => p.createdAt >= range.start && p.createdAt <= range.end).length;
    const g = (k: (p: (typeof prospects)[number]) => string[]) => group(prospects, k, (p) => p.stage.isWon, (p) => p.estimatedPotential ?? 0);
    const [stages, history] = await Promise.all([
      prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
      prisma.statusHistory.findMany({ where: { prospect: sc.prospects }, select: { prospectId: true, fromStageId: true, toStageId: true, createdAt: true } }),
    ]);
    const funnelStages = stages.filter((s) => !["Lost", "Not Interested", "On Hold"].includes(s.name));
    const reach = funnelReach(history, prospects, funnelStages);
    const durations = stageDurations(history);
    const outcomes = ["Won / Converted", "Lost", "Not Interested", "On Hold"].map((n) => ({ n, c: prospects.filter((p) => p.stage.name === n).length }));
    const stuck = prospects.filter((p) => !p.stage.isClosed && p.stage.name !== "New Prospect" && Date.now() - p.stageChangedAt.getTime() > 30 * 864e5)
      .sort((a, b) => a.stageChangedAt.getTime() - b.stageChangedAt.getTime());
    body = (
      <>
        <p className="mb-4 text-sm text-slate-600">{prospects.length} {noun} in scope (current snapshot). {created} added between {range.from} and {range.to}.
          {canExport && <> <a href={dl("prospects")} className="font-medium text-brand-600">Download CSV</a></>}</p>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="xl:col-span-2">
            <Section title="Conversion funnel (furthest stage each one has reached)">
              <Funnel rows={funnelStages.map((s, i) => ({ label: s.name, reached: reach[i].reached, ofTotal: reach[i].ofTotal, fromPrev: reach[i].fromPrev, avgDays: s.isWon ? null : durations.get(s.id)?.avgDays ?? null }))} />
              <p className="mt-2 text-xs text-slate-500">Step conversion below 50% is highlighted. Average days counts completed stays only. Records now Lost or On Hold still count for the stages they reached.</p>
            </Section>
          </div>
          <Section title="Where they ended up">
            <SplitBar parts={[
              { label: "Won", value: outcomes[0].c, className: "bg-emerald-500" },
              { label: "Lost", value: outcomes[1].c, className: "bg-rose-400" },
              { label: "Not interested", value: outcomes[2].c, className: "bg-slate-400" },
              { label: "On hold", value: outcomes[3].c, className: "bg-amber-400" },
            ]} />
            <p className="mt-3 text-xs text-slate-500">{prospects.length - outcomes.reduce((a, o) => a + o.c, 0)} {noun} are still in progress.</p>
          </Section>
          <Section title={`Stuck for 30+ days in the same stage (${stuck.length})`}>
            <ul className="divide-y divide-slate-100">
              {stuck.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Nothing stuck</li>}
              {stuck.slice(0, 8).map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0"><Link href={`/prospects/${p.id}`} className="font-medium hover:text-brand-600">{p.schoolName}</Link><div className="truncate text-xs text-slate-500">{p.stage.name} · {p.assignedTo?.name ?? "Unassigned"}</div></div>
                  <span className="shrink-0 tabular-nums text-xs text-slate-500">{Math.floor((Date.now() - p.stageChangedAt.getTime()) / 864e5)} days</span>
                </li>
              ))}
            </ul>
          </Section>
          {!accountType && <Section title="By type"><GroupTable first="Type" rows={g((p) => [ACCOUNT_TYPE_PLURALS[p.accountType] ?? p.accountType])} /></Section>}
          <Section title="By salesperson"><GroupTable first="Salesperson" rows={g((p) => [p.assignedTo?.name ?? "Unassigned"])} /></Section>
          <Section title="By state"><GroupTable first="State" rows={g((p) => [p.state ?? "Not set"])} /></Section>
          <Section title="By district"><GroupTable first="District" rows={g((p) => [p.district ?? "Not set"])} /></Section>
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
      where: { AND: [sc.opps, { OR: [{ createdAt: { gte: range.start, lte: range.end } }, { closedAt: { gte: range.start, lte: range.end } }, { stage: { notIn: ["Won", "Lost"] } }] }] },
      include: { owner: { select: { name: true } }, prospect: { select: { schoolName: true, state: true, category: true, accountType: true } }, lines: { include: { programme: { select: { name: true } } } } },
    });
    const wonIn = opps.filter((o) => o.stage === "Won" && o.closedAt && o.closedAt >= range.start && o.closedAt <= range.end);
    const lostIn = opps.filter((o) => o.stage === "Lost" && o.closedAt && o.closedAt >= range.start && o.closedAt <= range.end);
    const progRows = new Map<string, Row>();
    for (const o of opps) for (const l of o.lines) {
      const r = progRows.get(l.programme.name) ?? { label: l.programme.name, total: 0, won: 0, potential: 0 };
      r.total++; if (o.stage === "Won") r.won++; r.potential += l.amount; progRows.set(l.programme.name, r);
    }
    const deals = dealStats([...wonIn, ...lostIn]);
    const signedRows = wonIn.map((o) => ({ ...o, accountType: o.prospect.accountType }));
    const signed = signedStats(signedRows);
    const signedSchools = signedRows.filter((o) => o.accountType !== "Coaching");
    const signedCoaching = signedRows.filter((o) => o.accountType === "Coaching");
    body = (
      <>
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Kpi label="Won (period)" value={compactINR(deals.wonValue)} hint={`${deals.won} deals`} />
          <Kpi label="Win rate" value={deals.winRate == null ? "—" : `${deals.winRate}%`} hint={`${deals.won} won · ${deals.lost} lost`} />
          <Kpi label="Average deal" value={deals.avgDeal ? compactINR(deals.avgDeal) : "—"} />
          <Kpi label="Average cycle" value={deals.avgCycleDays == null ? "—" : `${Math.round(deals.avgCycleDays)} days`} hint="created → won" />
          <Kpi label="Students signed" value={signed.students.toLocaleString("en-IN")} hint={signed.missing ? `${signed.missing} won deal${signed.missing === 1 ? "" : "s"} without student count` : `${signed.deals} deals`} />
          <Kpi label="Avg price / student" value={signed.avg ? formatINR(signed.avg) : "—"} hint="signed value ÷ students" />
        </div>
        <p className="mb-4 text-sm text-slate-600">Open deals plus deals created or closed in the period. Won {formatINR(wonIn.reduce((a, o) => a + o.amount, 0))} ({wonIn.length}) and lost {lostIn.length} between {range.from} and {range.to}.
          {canExport && <> <a href={dl("opportunities")} className="font-medium text-brand-600">Download CSV</a></>}</p>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Deals signed (period)">
            <div className="scroll-x overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr><th className="th">Account</th><th className="th">Owner</th><th className="th text-right">Students</th><th className="th text-right">Value</th><th className="th text-right">Per student</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {wonIn.length === 0 && <tr><td className="td text-slate-400" colSpan={5}>No deals won in this period</td></tr>}
                  {[...wonIn].sort((a, b) => b.amount - a.amount).map((o) => {
                    const avg = avgPerStudent(o.amount, o.studentsSigned);
                    return (
                      <tr key={o.id}>
                        <td className="td"><Link href={`/opportunities/${o.id}`} className="font-medium hover:text-brand-600">{o.prospect.schoolName}</Link></td>
                        <td className="td">{o.owner.name}</td>
                        <td className="td text-right tabular-nums">{o.studentsSigned ? o.studentsSigned.toLocaleString("en-IN") : <span className="text-amber-700">Not added</span>}</td>
                        <td className="td text-right tabular-nums">{formatINR(o.amount)}</td>
                        <td className="td text-right tabular-nums">{avg ? formatINR(avg) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
          {accountType !== "Coaching" && <Section title="Students signed by grade (schools)">
            <StudentTable first="Grade" rows={studentsByRow(signedSchools, "School")} />
            {studentsByStage(signedSchools).length > 0 && <p className="mt-3 text-xs text-slate-500">By NEP stage: {studentsByStage(signedSchools).map((r) => `${r.label} ${r.students.toLocaleString("en-IN")}`).join(" · ")}</p>}
          </Section>}
          {accountType !== "School" && <Section title="Students signed by course (coaching)"><StudentTable first="Course / batch" rows={studentsByRow(signedCoaching, "Coaching")} /></Section>}
          <Section title="By stage"><GroupTable first="Stage" valueLabel="Value" rows={OPP_STAGES.map((s) => { const xs = opps.filter((o) => o.stage === s.name); return { label: s.name, total: xs.length, won: s.won ? xs.length : 0, potential: xs.reduce((a, o) => a + o.amount, 0) }; })} /></Section>
          <Section title="By programme"><GroupTable first="Programme" valueLabel="Value" rows={[...progRows.values()].sort((a, b) => b.potential - a.potential)} /></Section>
          <Section title="By owner"><GroupTable first="Owner" valueLabel="Value" rows={group(opps, (o) => [o.owner.name], (o) => o.stage === "Won", (o) => o.amount)} /></Section>
          <Section title="By state"><GroupTable first="State" valueLabel="Value" rows={group(opps, (o) => [o.prospect.state ?? "Not set"], (o) => o.stage === "Won", (o) => o.amount)} /></Section>
          <Section title="Lost reasons (period)"><CountTable first="Reason" rows={tally(lostIn.map((o) => o.lostReason))} /></Section>
          {!accountType && <Section title="By type"><GroupTable first="Type" valueLabel="Value" rows={group(opps, (o) => [ACCOUNT_TYPE_PLURALS[o.prospect.accountType] ?? o.prospect.accountType], (o) => o.stage === "Won", (o) => o.amount)} /></Section>}
          {accountType !== "Coaching" && <Section title="By board (schools)"><GroupTable first="Board" valueLabel="Value" rows={group(opps.filter((o) => o.prospect.accountType !== "Coaching"), (o) => [o.prospect.category ?? "Not set"], (o) => o.stage === "Won", (o) => o.amount)} /></Section>}
        </div>
      </>
    );
  }

  if (tab === "visits") {
    const months = lastMonths(6);
    const trendStart = new Date(`${months[0]}-01T00:00:00+05:30`);
    const actScope = sc.meetings;
    const [visits, trendVisits, meetings, tasks] = await Promise.all([
      prisma.meeting.findMany({ where: { AND: [actScope, { kind: KIND_VISIT, status: "Completed", scheduledAt: { gte: range.start, lte: range.end } }] }, select: { meetingType: true, outcome: true, checkInLat: true, prospectId: true, owner: { select: { name: true } }, prospect: { select: { city: true, district: true } } } }),
      prisma.meeting.findMany({ where: { AND: [actScope, { kind: KIND_VISIT, status: "Completed", scheduledAt: { gte: trendStart } }] }, select: { scheduledAt: true } }),
      prisma.meeting.findMany({ where: { AND: [actScope, { kind: KIND_MEETING, scheduledAt: { gte: range.start, lte: range.end } }] }, select: { meetingType: true, status: true, outcome: true, mode: true } }),
      prisma.followUp.findMany({ where: { AND: [sc.tasks, { dueAt: { gte: range.start, lte: range.end } }] }, select: { status: true, dueAt: true, completedAt: true, assignedTo: { select: { name: true } } } }),
    ]);
    const gps = visits.filter((v) => v.checkInLat != null).length;
    const fu = followUpDiscipline(tasks);
    const byPerson = new Map<string, typeof tasks>();
    for (const t of tasks) byPerson.set(t.assignedTo.name, [...(byPerson.get(t.assignedTo.name) ?? []), t]);
    const visitsByUser = tally(visits.map((v) => v.owner.name));
    body = (
      <>
        <p className="mb-4 text-sm text-slate-600">{visits.length} visits ({gps} GPS-verified) to {new Set(visits.map((v) => v.prospectId)).size} {noun}, {meetings.length} meetings and {tasks.length} follow-ups due between {range.from} and {range.to}.
          {canExport && <> <a href={dl("visits")} className="font-medium text-brand-600">Visits &amp; meetings CSV</a> · <a href={dl("followups")} className="font-medium text-brand-600">Follow-ups CSV</a></>}</p>
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Visits" value={visits.length} hint={`${pct(gps, visits.length) ?? 0}% GPS-verified`} />
          <Kpi label="Meetings held" value={meetings.filter((m) => m.status === "Completed").length} hint={`${meetings.filter((m) => m.status === "Cancelled").length} cancelled`} />
          <Kpi label="Follow-ups on time" value={fu.onTimeRate == null ? "—" : `${fu.onTimeRate}%`} hint={`${fu.onTime} of ${fu.onTime + fu.late + fu.overdue} due`} />
          <Kpi label="Overdue follow-ups" value={fu.overdue} hint="due in period, still open" />
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Visits · last 6 months"><ColumnChart points={bucketByMonth(trendVisits, (v) => v.scheduledAt, months)} /></Section>
          <Section title="Follow-up discipline (due in period)">
            <SplitBar parts={[
              { label: "On time", value: fu.onTime, className: "bg-emerald-500" },
              { label: "Done late", value: fu.late, className: "bg-amber-400" },
              { label: "Overdue", value: fu.overdue, className: "bg-rose-400" },
              { label: "Upcoming", value: fu.upcoming, className: "bg-slate-300" },
            ]} />
            <table className="mt-4 min-w-full text-sm">
              <thead><tr><th className="th">Salesperson</th><th className="th text-right">Due</th><th className="th text-right">On time</th><th className="th text-right">Overdue</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {[...byPerson.entries()].map(([name, rows]) => { const d = followUpDiscipline(rows); return (
                  <tr key={name}><td className="td">{name}</td><td className="td text-right tabular-nums">{d.onTime + d.late + d.overdue}</td><td className="td text-right tabular-nums">{d.onTimeRate == null ? "—" : `${d.onTimeRate}%`}</td><td className={`td text-right tabular-nums ${d.overdue ? "text-rose-700" : ""}`}>{d.overdue}</td></tr>
                ); })}
              </tbody>
            </table>
          </Section>
          <Section title="Visits by salesperson"><BarList empty="No visits in this period" rows={visitsByUser.map(([label, value]) => ({ label, value }))} /></Section>
          <Section title="Visits by district"><BarList empty="No visits in this period" rows={tally(visits.map((v) => v.prospect.district)).slice(0, 12).map(([label, value]) => ({ label, value }))} /></Section>
          <Section title="Visits by outcome"><CountTable first="Outcome" rows={tally(visits.map((v) => v.outcome))} /></Section>
          <Section title="Visits by purpose"><CountTable first="Purpose" rows={tally(visits.map((v) => v.meetingType))} /></Section>
          <Section title="Meetings by status"><CountTable first="Status" rows={tally(meetings.map((m) => m.status))} /></Section>
          <Section title="Meeting outcomes"><CountTable first="Outcome" rows={tally(meetings.filter((m) => m.status === "Completed").map((m) => m.outcome))} /></Section>
          <Section title="Meetings by mode"><CountTable first="Mode" rows={tally(meetings.map((m) => m.mode))} /></Section>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Reports & Analytics" actions={canExport && <Link href="/import-export" className="btn-secondary"><Icon name="download" /> All exports</Link>} />
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:inline-flex sm:overflow-x-auto">
        {tabs.map(([k, label]) => <Link key={k} href={`?tab=${k}&from=${range.from}&to=${range.to}${accountType ? `&type=${accountType}` : ""}`} className={`tap justify-center rounded-md px-3 py-1.5 text-center leading-tight sm:whitespace-nowrap ${tab === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>)}
      </div>
      <TypeTabs className="mb-3" current={accountType} href={(t) => `?tab=${tab}&from=${range.from}&to=${range.to}${t ? `&type=${t}` : ""}`} />
      {tab === "activity" && accountType && <p className="mb-3 text-xs text-slate-500">Team activity counts every visit and meeting; the School / Coaching switch applies to the other tabs.</p>}
      <RangeFilter basePath="/reports" from={range.from} to={range.to} extra={{ tab, type: accountType }} />
      {body}
    </>
  );
}
