import Link from "next/link";
import { PageHeader, Section, Empty, StatCard } from "@/components/ui";
import { SearchSelect } from "@/components/SearchSelect";
import { ShareReport } from "@/components/ShareReport";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { KIND_MEETING, KIND_VISIT, KIND_WORKSHOP } from "@/lib/constants";
import { endOfIstDay, istDateString, startOfIstDay } from "@/lib/format";
import { activityHeading, inr, reportTotals, shiftDate } from "@/lib/daily-report";
import { getDailyReport } from "@/server/daily-report";
import { getVisibleOwners } from "@/server/queries";

type P = { rep?: string; date?: string };

export default async function DailyReportPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const today = istDateString();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date <= today ? params.date : today;
  const owners = await getVisibleOwners(scopeUser, teamIds);
  const isManager = owners.length > 1 && (can(user.role, "team.view") || can(user.role, "prospects.viewAll"));
  const repId = params.rep && owners.some((o) => o.id === params.rep) ? params.rep : user.id;
  const report = await getDailyReport(repId, date);
  const link = (over: P) => {
    const q = new URLSearchParams({ rep: repId, date, ...over } as Record<string, string>);
    if (q.get("rep") === user.id) q.delete("rep");
    if (q.get("date") === today) q.delete("date");
    const s = q.toString();
    return `/daily-report${s ? `?${s}` : ""}`;
  };

  // Managers: one line per person with what they logged that day, to open and send each report.
  const team = isManager
    ? await prisma.meeting.groupBy({
        by: ["ownerId", "kind"],
        where: {
          ownerId: { in: owners.map((o) => o.id) }, status: "Completed",
          OR: [
            { kind: { in: [KIND_VISIT, KIND_WORKSHOP] }, scheduledAt: { gte: startOfIstDay(date), lte: endOfIstDay(date) } },
            { kind: KIND_MEETING, completedAt: { gte: startOfIstDay(date), lte: endOfIstDay(date) } },
          ],
        },
        _count: true,
      })
    : [];
  const activeOwners = isManager
    ? await prisma.user.findMany({ where: { id: { in: owners.map((o) => o.id) }, isActive: true, role: { in: ["SALES_EXEC", "BDM", "ASM", "RSM", "STATE_HEAD"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : [];

  if (!report) return <Empty>That person could not be found.</Empty>;
  const t = reportTotals(report);

  return (
    <>
      <PageHeader title="Daily report" subtitle={`${report.repName} · ${report.dateLabel}`} />

      <form className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        {isManager && (
          <SearchSelect name="rep" defaultValue={repId} aria-label="Salesperson" className="input min-w-[12rem] flex-1 sm:flex-none">
            {owners.map((o) => <option key={o.id} value={o.id}>{o.id === user.id ? `${o.name} (me)` : o.name}</option>)}
          </SearchSelect>
        )}
        <input type="date" name="date" defaultValue={date} max={today} aria-label="Date" className="input w-auto" />
        <button className="btn-secondary">Show</button>
        <div className="ml-auto flex gap-2 text-sm">
          <Link href={link({ date: shiftDate(date, -1) })} className="btn-secondary">‹ Previous day</Link>
          {date < today && <Link href={link({ date: shiftDate(date, 1) })} className="btn-secondary">Next day ›</Link>}
        </div>
      </form>

      {/* Phones: share buttons first, so they are one tap away. */}
      <div className="mb-6 lg:hidden"><ShareReport report={report} /></div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Field visits" value={t.visits} />
            <StatCard label="Meetings" value={t.meetings} />
            <StatCard label="New schools / institutes" value={report.newSchools.length} />
            {t.workshops ? <StatCard label="Workshops" value={t.workshops} /> : <StatCard label="Photos" value={t.photos} />}
          </div>

          <Section title={`${t.workshops ? "Visits, meetings & workshops" : "Visits & meetings"} (${report.done.length})`}>
            {report.done.length ? (
              <ol className="space-y-4">
                {report.done.map((a, i) => (
                  <li key={i} className={`border-l-4 pl-3 ${a.kind === KIND_WORKSHOP ? "border-teal-500" : a.kind === KIND_MEETING ? "border-indigo-400" : "border-amber-400"}`}>
                    <div className="font-medium text-slate-900">{i + 1}. {activityHeading(a)}</div>
                    <div className="text-xs text-slate-500">{[a.time, a.purpose].filter(Boolean).join(" · ")}</div>
                    {a.outcome && <div className="mt-1 text-sm font-medium text-teal-700">{a.outcome}</div>}
                    {a.notes && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{a.notes}</p>}
                    {a.nextSteps && <p className="mt-1 text-sm text-slate-700"><span className="text-slate-500">Next:</span> {a.nextSteps}</p>}
                    {a.photos > 0 && <div className="mt-1 text-xs text-slate-500">{a.photos} photo{a.photos === 1 ? "" : "s"}</div>}
                  </li>
                ))}
              </ol>
            ) : <Empty>No visits or meetings logged on this day.</Empty>}
          </Section>

          {report.missed.length > 0 && (
            <Section title={`Planned but not done (${report.missed.length})`}>
              <ul className="space-y-1 text-sm text-slate-600">
                {report.missed.map((m, i) => <li key={i}>• {m.school} · {m.kind}{m.status === "Cancelled" ? " (cancelled)" : ""}</li>)}
              </ul>
            </Section>
          )}

          {(report.newSchools.length > 0 || report.stageMoves.length > 0 || report.newDeals.length > 0 || report.closedDeals.length > 0) && (
            <Section title="New records and opportunities">
              <ul className="space-y-1 text-sm text-slate-700">
                {report.newSchools.map((s, i) => <li key={`n${i}`}>• New: {s.school}{s.city ? `, ${s.city}` : ""}</li>)}
                {report.stageMoves.map((m, i) => <li key={`m${i}`}>• {m.school}: {m.from ? `${m.from} → ` : ""}{m.to}</li>)}
                {report.newDeals.map((d, i) => <li key={`d${i}`}>• New opportunity: {d.school} · {inr(d.amount)} ({d.stage})</li>)}
                {report.closedDeals.map((d, i) => <li key={`c${i}`}>• {d.won ? "Won" : "Lost"}: {d.school} · {inr(d.amount)}</li>)}
              </ul>
            </Section>
          )}

          <Section title={`Plan for ${report.tomorrowLabel} (${report.tomorrow.length})`}>
            {report.tomorrow.length ? (
              <ul className="space-y-1 text-sm text-slate-700">
                {report.tomorrow.map((p, i) => <li key={i}>• {p.time ? `${p.time} · ` : ""}{p.school} · {p.what}</li>)}
              </ul>
            ) : <p className="text-sm text-slate-500">Nothing planned yet.</p>}
            {report.overdueTasks > 0 && <p className="mt-2 text-sm font-medium text-rose-700">{report.overdueTasks} overdue task{report.overdueTasks === 1 ? "" : "s"}</p>}
            {report.tasksDone > 0 && <p className="mt-2 text-xs text-slate-500">{report.tasksDone} task{report.tasksDone === 1 ? "" : "s"} completed on this day</p>}
          </Section>
        </div>

        <div className="space-y-6">
          <div className="hidden lg:block"><ShareReport report={report} /></div>
          {isManager && activeOwners.length > 0 && (
            <Section title="Team on this day">
              <ul className="divide-y divide-slate-100 text-sm">
                {activeOwners.map((o) => {
                  const v = team.find((g) => g.ownerId === o.id && g.kind === KIND_VISIT)?._count ?? 0;
                  const m = team.find((g) => g.ownerId === o.id && g.kind === KIND_MEETING)?._count ?? 0;
                  const w = team.find((g) => g.ownerId === o.id && g.kind === KIND_WORKSHOP)?._count ?? 0;
                  return (
                    <li key={o.id}>
                      <Link href={link({ rep: o.id })} className={`flex items-center justify-between gap-2 py-2 hover:text-brand-600 ${o.id === repId ? "font-semibold text-brand-700" : ""}`}>
                        <span className="truncate">{o.name}</span>
                        <span className={`shrink-0 text-xs ${v + m + w ? "text-slate-600" : "text-rose-600"}`}>{v} visit{v === 1 ? "" : "s"} · {m} meeting{m === 1 ? "" : "s"}{w ? ` · ${w} workshop${w === 1 ? "" : "s"}` : ""}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
