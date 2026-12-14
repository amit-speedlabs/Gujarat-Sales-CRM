import Link from "next/link";
import { prisma } from "@/lib/db";
import { Section } from "@/components/ui";
import { BarList, Kpi, SplitBar } from "@/components/Charts";
import { pct } from "@/lib/analytics";
import { COACHING_PROFILE_CHECKS, PROFILE_CHECKS, profileChecksFor, profileCompleteness } from "@/lib/school-profile";
import { formatDate } from "@/lib/format";
import { scopes, type ReportContext } from "./context";

const STALE_DAYS = 30;

export async function QualityTab({ ctx }: { ctx: ReportContext }) {
  const s = scopes(ctx);
  const schools = await prisma.prospect.findMany({
    where: s.prospects,
    include: {
      stage: { select: { name: true, isClosed: true } },
      assignedTo: { select: { name: true } },
      _count: { select: { contacts: true } },
      meetings: { select: { scheduledAt: true }, orderBy: { scheduledAt: "desc" }, take: 1 },
      statusHistory: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  const scored = schools.map((p) => {
    const { score, missing } = profileCompleteness({ ...p, contactsCount: p._count.contacts });
    const last = Math.max(p.createdAt.getTime(), p.meetings[0]?.scheduledAt.getTime() ?? 0, p.statusHistory[0]?.createdAt.getTime() ?? 0);
    return { p, score, missing, last: new Date(Math.min(last, Date.now())) };
  });
  const n = scored.length;
  const avg = n ? Math.round(scored.reduce((a, x) => a + x.score, 0) / n) : 0;
  const complete = scored.filter((x) => x.score >= 80).length;
  const partial = scored.filter((x) => x.score >= 50 && x.score < 80).length;
  const thin = n - complete - partial;
  const staleCut = Date.now() - STALE_DAYS * 864e5;
  const stale = scored.filter((x) => !x.p.stage.isClosed && x.last.getTime() < staleCut).sort((a, b) => a.last.getTime() - b.last.getTime());

  // Each check counts only the records it applies to (board is school-only, exams coaching-only).
  const labels = [...new Set([...(ctx.accountType !== "Coaching" ? PROFILE_CHECKS : []), ...(ctx.accountType !== "School" ? COACHING_PROFILE_CHECKS : [])].map((c) => c.label))];
  const coverage = labels.map((label) => {
    const applies = scored.filter((x) => profileChecksFor(x.p.accountType).some((c) => c.label === label));
    const have = applies.filter((x) => !x.missing.includes(label)).length;
    const of = applies.length;
    return { label, value: pct(have, of) ?? 0, display: `${pct(have, of) ?? 0}%`, hint: `${have}/${of}` };
  }).filter((r) => r.hint !== "0/0").sort((a, b) => a.value - b.value);

  const byOwner = new Map<string, { sum: number; n: number }>();
  for (const x of scored) {
    const k = x.p.assignedTo?.name ?? "Unassigned";
    const r = byOwner.get(k) ?? { sum: 0, n: 0 };
    r.sum += x.score; r.n++;
    byOwner.set(k, r);
  }
  const worst = scored.filter((x) => !x.p.stage.isClosed).sort((a, b) => a.score - b.score).slice(0, 15);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Avg profile completeness" value={`${avg}%`} hint={`${n} records`} />
        <Kpi label="Complete profiles" value={complete} hint={`${pct(complete, n) ?? 0}% at 80% or more`} />
        <Kpi label="With Google location" value={`${coverage.find((c) => c.label === "Google location")?.value ?? 0}%`} />
        <Kpi label={`No activity in ${STALE_DAYS} days`} value={stale.length} hint="open records" />
      </div>
      <Section title="Profile completeness">
        <SplitBar parts={[
          { label: "Complete (80%+)", value: complete, className: "bg-emerald-500" },
          { label: "Partial (50–79%)", value: partial, className: "bg-amber-400" },
          { label: "Thin (under 50%)", value: thin, className: "bg-rose-400" },
        ]} />
      </Section>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Field coverage (share of records with each field)">
          <BarList max={100} rows={coverage} />
        </Section>
        <Section title="Average completeness by owner">
          <BarList max={100} rows={[...byOwner.entries()].map(([label, r]) => ({ label, value: Math.round(r.sum / r.n), display: `${Math.round(r.sum / r.n)}%`, hint: `${r.n} records` })).sort((a, b) => a.value - b.value)} />
        </Section>
        <Section title="Least complete open records">
          <ul className="divide-y divide-slate-100">
            {worst.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Nothing open</li>}
            {worst.map((x) => (
              <li key={x.p.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <Link href={`/prospects/${x.p.id}`} className="font-medium hover:text-brand-600">{x.p.schoolName}</Link>
                  <div className="truncate text-xs text-slate-500">{x.p.assignedTo?.name ?? "Unassigned"} · missing {x.missing.slice(0, 4).join(", ")}{x.missing.length > 4 ? ` +${x.missing.length - 4}` : ""}</div>
                </div>
                <span className={`shrink-0 tabular-nums font-medium ${x.score < 50 ? "text-rose-700" : "text-amber-700"}`}>{x.score}%</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={`Open records with no activity in ${STALE_DAYS}+ days`}>
          <ul className="divide-y divide-slate-100">
            {stale.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Everything open has recent activity</li>}
            {stale.slice(0, 15).map((x) => (
              <li key={x.p.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <Link href={`/prospects/${x.p.id}`} className="font-medium hover:text-brand-600">{x.p.schoolName}</Link>
                  <div className="truncate text-xs text-slate-500">{x.p.stage.name} · {x.p.assignedTo?.name ?? "Unassigned"}</div>
                </div>
                <span className="shrink-0 text-xs text-slate-500">last {formatDate(x.last)}</span>
              </li>
            ))}
          </ul>
          {stale.length > 15 && <p className="mt-2 text-xs text-slate-500">and {stale.length - 15} more.</p>}
        </Section>
      </div>
    </div>
  );
}
