import { prisma } from "@/lib/db";
import { Section } from "@/components/ui";
import { BarList, ColumnChart, Kpi } from "@/components/Charts";
import { OPEN_OPP_STAGES } from "@/lib/opportunity";
import { avgPerStudent } from "@/lib/won-details";
import { bucketByMonth, changePct, dealStats, forecastByMonth, lastMonths, nextMonths, pct, previousPeriod } from "@/lib/analytics";
import { endOfIstDay, formatINR, istDateString } from "@/lib/format";
import { compactINR, scopes, type ReportContext } from "./context";
import { FIELD_VISITS_DONE, MEETINGS_HELD } from "@/lib/activity";
import { KIND_WORKSHOP } from "@/lib/constants";
import { scheduledUntil, workshopCounts } from "@/lib/workshop";

export async function OverviewTab({ ctx }: { ctx: ReportContext }) {
  const s = scopes(ctx);
  const { start, end } = ctx.range;
  const prev = previousPeriod(start, end);
  const months = lastMonths(6);
  const trendStart = new Date(`${months[0]}-01T00:00:00+05:30`);
  const earliest = new Date(Math.min(trendStart.getTime(), prev.start.getTime()));
  const inR = (d: Date | null, a: Date, b: Date) => !!d && d >= a && d <= b;

  const [prospects, visits, meetings, opps, openOpps, workshops] = await Promise.all([
    prisma.prospect.findMany({ where: { AND: [s.prospects, { createdAt: { gte: earliest } }] }, select: { createdAt: true } }),
    prisma.meeting.findMany({ where: { AND: [s.meetings, FIELD_VISITS_DONE, { scheduledAt: { gte: earliest } }] }, select: { scheduledAt: true, checkInLat: true, owner: { select: { name: true } } } }),
    prisma.meeting.findMany({ where: { AND: [s.meetings, MEETINGS_HELD, { completedAt: { gte: earliest } }] }, select: { completedAt: true } }),
    prisma.opportunity.findMany({
      where: { AND: [s.opps, { OR: [{ createdAt: { gte: earliest } }, { closedAt: { gte: earliest } }] }] },
      select: { stage: true, amount: true, probability: true, expectedCloseDate: true, createdAt: true, closedAt: true, studentsSigned: true, owner: { select: { name: true } } },
    }),
    prisma.opportunity.findMany({
      where: { AND: [s.opps, { stage: { in: OPEN_OPP_STAGES } }] },
      select: { stage: true, amount: true, probability: true, expectedCloseDate: true, createdAt: true, closedAt: true },
    }),
    prisma.meeting.findMany({ where: { AND: [s.meetings, { kind: KIND_WORKSHOP, scheduledAt: { gte: earliest } }] }, select: { status: true, scheduledAt: true } }),
  ]);

  const count = <T,>(xs: T[], d: (x: T) => Date | null, a: Date, b: Date) => xs.filter((x) => inR(d(x), a, b)).length;
  const newNow = count(prospects, (p) => p.createdAt, start, end);
  const newPrev = count(prospects, (p) => p.createdAt, prev.start, prev.end);
  const visNow = visits.filter((v) => inR(v.scheduledAt, start, end));
  const visPrev = count(visits, (v) => v.scheduledAt, prev.start, prev.end);
  const meetNow = count(meetings, (m) => m.completedAt, start, end);
  const meetPrev = count(meetings, (m) => m.completedAt, prev.start, prev.end);
  const wsUntil = endOfIstDay(scheduledUntil(ctx.range.to, istDateString()));
  const wsNow = workshopCounts(workshops.filter((w) => inR(w.scheduledAt, start, wsUntil)));
  const wsPrev = workshopCounts(workshops.filter((w) => inR(w.scheduledAt, prev.start, prev.end)));
  const oppNow = count(opps, (o) => o.createdAt, start, end);
  const oppPrev = count(opps, (o) => o.createdAt, prev.start, prev.end);
  const closedNow = opps.filter((o) => (o.stage === "Won" || o.stage === "Lost") && inR(o.closedAt, start, end));
  const closedPrev = opps.filter((o) => (o.stage === "Won" || o.stage === "Lost") && inR(o.closedAt, prev.start, prev.end));
  const deals = dealStats(closedNow);
  const dealsPrev = dealStats(closedPrev);
  const wonNow = closedNow.filter((o) => o.stage === "Won");
  const studentsNow = wonNow.reduce((a, o) => a + (o.studentsSigned ?? 0), 0);
  const perStudent = avgPerStudent(wonNow.filter((o) => o.studentsSigned).reduce((a, o) => a + o.amount, 0), studentsNow);
  const weighted = openOpps.reduce((a, o) => a + (o.amount * o.probability) / 100, 0);
  const openTotal = openOpps.reduce((a, o) => a + o.amount, 0);
  const forecast = forecastByMonth(openOpps, nextMonths(6), OPEN_OPP_STAGES);

  const wonByOwner = new Map<string, number>();
  for (const o of closedNow) if (o.stage === "Won") wonByOwner.set(o.owner.name, (wonByOwner.get(o.owner.name) ?? 0) + o.amount);
  const visitsByUser = new Map<string, { n: number; gps: number }>();
  for (const v of visNow) {
    const r = visitsByUser.get(v.owner.name) ?? { n: 0, gps: 0 };
    r.n++; if (v.checkInLat != null) r.gps++;
    visitsByUser.set(v.owner.name, r);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">Figures for {ctx.range.from} to {ctx.range.to}, compared with the same number of days just before. Pipeline and forecast are as of today.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={ctx.accountType === "Coaching" ? "New institutes" : ctx.accountType === "School" ? "New schools" : "New schools & institutes"} value={newNow} change={changePct(newNow, newPrev)} />
        <Kpi label="Field visits" value={visNow.length} change={changePct(visNow.length, visPrev)} hint={visNow.length ? `${pct(visNow.filter((v) => v.checkInLat != null).length, visNow.length)}% GPS-verified` : undefined} />
        <Kpi label="Meetings held" value={meetNow} change={changePct(meetNow, meetPrev)} />
        <Kpi label="Workshops scheduled" value={wsNow.scheduled} change={changePct(wsNow.scheduled, wsPrev.scheduled)} hint={`${wsNow.upcoming} upcoming`} href={`/reports?tab=workshops&from=${ctx.range.from}&to=${ctx.range.to}${ctx.accountType ? `&type=${ctx.accountType}` : ""}`} />
        <Kpi label="Workshops completed" value={wsNow.completed} change={changePct(wsNow.completed, wsPrev.completed)} hint={wsNow.completionRate == null ? undefined : `${wsNow.completionRate}% of scheduled`} href={`/reports?tab=workshops&from=${ctx.range.from}&to=${ctx.range.to}${ctx.accountType ? `&type=${ctx.accountType}` : ""}`} />
        <Kpi label="Opportunities created" value={oppNow} change={changePct(oppNow, oppPrev)} />
        <Kpi label="Revenue won" value={compactINR(deals.wonValue)} change={changePct(deals.wonValue, dealsPrev.wonValue)} hint={`${deals.won} deal${deals.won === 1 ? "" : "s"}${studentsNow ? ` · ${studentsNow.toLocaleString("en-IN")} students` : ""}${perStudent ? ` · ₹${perStudent.toLocaleString("en-IN")}/student` : ""}`} />
        <Kpi label="Win rate" value={deals.winRate == null ? "—" : `${deals.winRate}%`} hint={`${deals.won} won · ${deals.lost} lost`} />
        <Kpi label="Weighted pipeline" value={compactINR(weighted)} hint={`${compactINR(openTotal)} open · ${openOpps.length} deals`} />
        <Kpi label="Avg sales cycle" value={deals.avgCycleDays == null ? "—" : `${Math.round(deals.avgCycleDays)} days`} hint={deals.avgDeal ? `avg deal ${compactINR(deals.avgDeal)}` : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Section title="New accounts · 6 months"><ColumnChart points={bucketByMonth(prospects, (p) => p.createdAt, months)} /></Section>
        <Section title="Visits · 6 months"><ColumnChart points={bucketByMonth(visits, (v) => v.scheduledAt, months)} /></Section>
        <Section title="Meetings held · 6 months"><ColumnChart points={bucketByMonth(meetings, (m) => m.completedAt, months)} /></Section>
        <Section title="Revenue won · 6 months"><ColumnChart format={compactINR} points={bucketByMonth(opps.filter((o) => o.stage === "Won"), (o) => o.closedAt, months, (o) => o.amount)} /></Section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Forecast: weighted pipeline by expected close month">
          <ColumnChart format={compactINR} points={forecast.rows.map((r) => ({ label: r.label, short: r.short, value: r.weighted }))} />
          <div className="scroll-x mt-4 overflow-x-auto"><table className="min-w-full text-sm">
            <thead><tr><th className="th">Month</th><th className="th text-right">Deals</th><th className="th text-right">Open value</th><th className="th text-right">Weighted</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.rows.map((r) => (
                <tr key={r.key}><td className="td">{r.label}</td><td className="td text-right tabular-nums">{r.count}</td><td className="td text-right tabular-nums">{formatINR(r.total)}</td><td className="td text-right tabular-nums">{formatINR(r.weighted)}</td></tr>
              ))}
              {forecast.undated.count > 0 && <tr className="text-slate-500"><td className="td">No close date</td><td className="td text-right tabular-nums">{forecast.undated.count}</td><td className="td text-right tabular-nums">{formatINR(forecast.undated.total)}</td><td className="td text-right tabular-nums">{formatINR(forecast.undated.weighted)}</td></tr>}
            </tbody>
          </table></div>
          <p className="mt-2 text-xs text-slate-500">Weighted = deal value × stage probability. Deals whose close date has passed are counted in the current month.</p>
        </Section>
        <div className="space-y-6">
          <Section title="Revenue won by salesperson (period)">
            <BarList format={compactINR} empty="No deals won in this period" rows={[...wonByOwner.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }))} />
          </Section>
          <Section title="Visits by salesperson (period)">
            <BarList empty="No visits in this period" rows={[...visitsByUser.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([label, r]) => ({ label, value: r.n, hint: `${pct(r.gps, r.n)}% GPS` }))} />
          </Section>
        </div>
      </div>
    </div>
  );
}
