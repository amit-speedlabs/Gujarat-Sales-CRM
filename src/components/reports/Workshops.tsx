import Link from "next/link";
import { prisma } from "@/lib/db";
import { Section } from "@/components/ui";
import { BarList, ColumnChart, Kpi, SplitBar } from "@/components/Charts";
import { bucketByMonth, changePct, lastMonths, previousPeriod } from "@/lib/analytics";
import { KIND_WORKSHOP } from "@/lib/constants";
import { endOfIstDay, formatINR, istDateString } from "@/lib/format";
import { parseStages, stageLabel } from "@/lib/nep-stages";
import { scheduledUntil, workshopCounts, workshopSummary } from "@/lib/workshop";
import { compactINR, scopes, type ReportContext } from "./context";

const tally = (vals: (string | null)[]) => {
  const m = new Map<string, number>();
  for (const v of vals) m.set(v ?? "Not set", (m.get(v ?? "Not set") ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
};

/** Reports → Workshops: scheduled vs completed, reach, fees and how workshops feed the funnel. */
export async function WorkshopsTab({ ctx }: { ctx: ReportContext }) {
  const s = scopes(ctx);
  const { start, end } = ctx.range;
  const prev = previousPeriod(start, end);
  const months = lastMonths(6);
  const trendStart = new Date(`${months[0]}-01T00:00:00+05:30`);
  const earliest = new Date(Math.min(trendStart.getTime(), prev.start.getTime()));

  const all = await prisma.meeting.findMany({
    where: { AND: [s.meetings, { kind: KIND_WORKSHOP, scheduledAt: { gte: earliest } }] },
    select: {
      prospectId: true, status: true, scheduledAt: true, completedAt: true, outcome: true, workshopTopic: true, workshopFormat: true,
      workshopFee: true, workshopGrades: true, workshopStudents: true, workshopTeachers: true, workshopFeedback: true,
      owner: { select: { name: true } }, prospect: { select: { district: true } },
    },
  });
  const inR = (d: Date, a: Date, b: Date) => d >= a && d <= b;
  const now = all.filter((w) => inR(w.scheduledAt, start, end));
  // Counts include workshops booked for the rest of the month when the period ends today.
  const until = endOfIstDay(scheduledUntil(ctx.range.to, istDateString()));
  const booked = all.filter((w) => inR(w.scheduledAt, start, until));
  const before = all.filter((w) => inR(w.scheduledAt, prev.start, prev.end));
  const c = workshopCounts(booked);
  const cPrev = workshopCounts(before);
  const held = now.filter((w) => w.status === "Completed");
  const opps = held.length
    ? await prisma.opportunity.findMany({ where: { prospectId: { in: [...new Set(held.map((w) => w.prospectId))] } }, select: { prospectId: true, createdAt: true, stage: true } })
    : [];
  const sum = workshopSummary(held, opps);

  const byPerson = new Map<string, { scheduled: number; done: number; students: number; fee: number }>();
  for (const w of booked) {
    if (w.status === "Cancelled") continue;
    const r = byPerson.get(w.owner.name) ?? { scheduled: 0, done: 0, students: 0, fee: 0 };
    r.scheduled++;
    if (w.status === "Completed") { r.done++; r.students += w.workshopStudents ?? 0; r.fee += w.workshopFormat === "Paid" ? w.workshopFee ?? 0 : 0; }
    byPerson.set(w.owner.name, r);
  }
  const grades = held.flatMap((w) => parseStages(w.workshopGrades).map((k) => ({ k, n: w.workshopStudents ?? 0 })));
  const byGrade = new Map<string, number>();
  for (const g of grades) byGrade.set(g.k, (byGrade.get(g.k) ?? 0) + 1);
  const csv = ctx.canExport ? ctx.dl("workshops") : null;

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Workshops dated {ctx.range.from} to {ctx.range.to}, compared with the same number of days just before. &quot;Scheduled&quot; counts every workshop booked for the period, including the ones already conducted and, when the period ends today, the ones booked for the rest of the month; cancelled ones are left out.
        {csv && <> <a href={csv} className="font-medium text-brand-600">Workshops CSV</a></>}
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Workshops scheduled" value={c.scheduled} change={changePct(c.scheduled, cPrev.scheduled)} hint={`${c.upcoming} upcoming · ${c.cancelled} cancelled`} href="/workshops?view=upcoming" />
        <Kpi label="Workshops completed" value={c.completed} change={changePct(c.completed, cPrev.completed)} hint={c.completionRate == null ? undefined : `${c.completionRate}% of scheduled · ${c.pending} outcome pending`} href={`/workshops?view=done&from=${ctx.range.from}&to=${ctx.range.to}`} />
        <Kpi label="Students reached" value={sum.students.toLocaleString("en-IN")} hint={`${sum.teachers} teachers · ${sum.schools} schools`} />
        <Kpi label="Led to a deal" value={sum.oppRate == null ? "—" : `${sum.oppRate}%`} hint={`${sum.schoolsWithOpp} schools with an opportunity · ${sum.schoolsWon} won`} />
        <Kpi label="Free demos" value={sum.free} />
        <Kpi label="Paid workshops" value={sum.paid} />
        <Kpi label="Workshop fees" value={compactINR(sum.feeCollected)} hint={sum.paid ? `avg ${formatINR(Math.round(sum.feeCollected / sum.paid))}` : undefined} />
        <Kpi label="Positive outcome" value={held.length ? `${Math.round((sum.positive / held.length) * 100)}%` : "—"} hint={`${sum.positive} of ${held.length} workshops`} />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Section title="Workshops scheduled · 6 months"><ColumnChart points={bucketByMonth(all.filter((w) => w.status !== "Cancelled"), (w) => w.scheduledAt, months)} /></Section>
        <Section title="Workshops completed · 6 months"><ColumnChart points={bucketByMonth(all.filter((w) => w.status === "Completed"), (w) => w.scheduledAt, months)} /></Section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Scheduled vs completed by salesperson">
          {byPerson.size === 0 ? <p className="py-6 text-center text-sm text-slate-400">No workshops in this period</p> : (
            <div className="scroll-x overflow-x-auto"><table className="min-w-full text-sm">
              <thead><tr><th className="th">Salesperson</th><th className="th text-right">Scheduled</th><th className="th text-right">Completed</th><th className="th text-right">Students</th><th className="th text-right">Fees</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {[...byPerson.entries()].sort((a, b) => b[1].scheduled - a[1].scheduled).map(([name, r]) => (
                  <tr key={name}><td className="td">{name}</td><td className="td text-right tabular-nums">{r.scheduled}</td><td className="td text-right tabular-nums">{r.done}</td><td className="td text-right tabular-nums">{r.students.toLocaleString("en-IN")}</td><td className="td text-right tabular-nums">{formatINR(r.fee)}</td></tr>
                ))}
              </tbody>
            </table></div>
          )}
        </Section>
        <Section title="Status of workshops in the period">
          <SplitBar parts={[
            { label: "Completed", value: c.completed, className: "bg-emerald-500" },
            { label: "Upcoming", value: c.upcoming, className: "bg-sky-400" },
            { label: "Outcome pending", value: c.pending, className: "bg-amber-400" },
            { label: "Cancelled", value: c.cancelled, className: "bg-slate-300" },
          ]} />
          <p className="mt-3 text-xs text-slate-500"><Link href="/workshops?view=overdue" className="text-brand-600 hover:underline">See workshops waiting for an outcome</Link></p>
        </Section>
        <Section title="Outcomes"><BarList empty="No workshops conducted" rows={tally(held.map((w) => w.outcome))} /></Section>
        <Section title="School feedback"><BarList empty="No workshops conducted" rows={tally(held.map((w) => w.workshopFeedback))} /></Section>
        <Section title="By topic"><BarList empty="No workshops conducted" rows={tally(held.map((w) => w.workshopTopic))} /></Section>
        <Section title="Grades covered"><BarList empty="No grades recorded" rows={[...byGrade.entries()].map(([k, value]) => ({ label: stageLabel(k), value })).sort((a, b) => b.value - a.value)} /></Section>
        <Section title="By district"><BarList empty="No workshops conducted" rows={tally(held.map((w) => w.prospect.district)).slice(0, 12)} /></Section>
        <Section title="Students reached by salesperson"><BarList empty="No workshops conducted" rows={[...byPerson.entries()].map(([label, r]) => ({ label, value: r.students })).filter((r) => r.value).sort((a, b) => b.value - a.value)} /></Section>
      </div>
    </div>
  );
}
