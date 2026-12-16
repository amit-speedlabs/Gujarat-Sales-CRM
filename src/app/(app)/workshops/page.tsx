import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { PageHeader, Section, Empty, StatCard } from "@/components/ui";
import { RangeFilter } from "@/components/RangeFilter";
import { Icon } from "@/components/Icon";
import { SearchSelect } from "@/components/SearchSelect";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere } from "@/lib/scope";
import { KIND_WORKSHOP } from "@/lib/constants";
import { endOfIstDay, formatDate, formatINR, formatTime, istDateString, resolveRange } from "@/lib/format";
import { PAID, POSITIVE_WORKSHOP_OUTCOMES, scheduledUntil, workshopSummary } from "@/lib/workshop";
import { getVisibleOwners } from "@/server/queries";
import { WORKSHOPS_SCHEDULED } from "@/lib/activity";

type P = { view?: string; format?: string; from?: string; to?: string; owner?: string; q?: string };

const STATUS_STYLE: Record<string, string> = {
  Scheduled: "bg-sky-50 text-sky-700 ring-sky-200",
  Completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
};
const FORMAT_PARAM: Record<string, string> = { free: "Free demo", paid: PAID };

export default async function WorkshopsPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const view = ["done", "upcoming", "overdue", "review", "cancelled"].includes(params.view ?? "") ? params.view! : "done";
  const formatParam = FORMAT_PARAM[params.format ?? ""] ? params.format! : "";
  const q = params.q?.trim();
  const { user, scopeUser, teamIds } = await getScope();
  const reviewer = can(user.role, "meetings.review");
  const isManager = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const range = resolveRange(params, "month");
  const dated = view === "done" || view === "cancelled";
  const grace = new Date(Date.now() - 4 * 3600e3);
  const inRange = { scheduledAt: { gte: range.start, lte: range.end } };

  const filters: Record<string, Prisma.MeetingWhereInput> = {
    done: { status: "Completed", ...inRange },
    upcoming: { status: "Scheduled", scheduledAt: { gte: grace } },
    overdue: { status: "Scheduled", scheduledAt: { lt: grace } },
    ...(reviewer ? { review: { status: "Completed", reviewedById: null, NOT: { ownerId: user.id } } } : {}),
    cancelled: { status: "Cancelled", ...inRange },
  };
  const base: Prisma.MeetingWhereInput = {
    AND: [
      { kind: KIND_WORKSHOP },
      activityScopeWhere(scopeUser, teamIds, "ownerId"),
      params.owner ? { ownerId: params.owner } : {},
      formatParam ? { workshopFormat: FORMAT_PARAM[formatParam] } : {},
      q ? { OR: [
        { title: { contains: q, mode: "insensitive" } },
        { prospect: { schoolName: { contains: q, mode: "insensitive" } } },
        { prospect: { crmId: { contains: q, mode: "insensitive" } } },
        { prospect: { city: { contains: q, mode: "insensitive" } } },
        { owner: { name: { contains: q, mode: "insensitive" } } },
        { workshopTrainer: { contains: q, mode: "insensitive" } },
        { outcome: { contains: q, mode: "insensitive" } },
      ] } : {},
    ],
  };

  const [items, counts, owners, scheduledInRange] = await Promise.all([
    prisma.meeting.findMany({
      where: { AND: [base, filters[view] ?? filters.done] },
      orderBy: { scheduledAt: view === "upcoming" ? "asc" : "desc" }, take: 500,
      include: {
        prospect: { select: { id: true, schoolName: true, city: true } },
        owner: { select: { id: true, name: true } },
        _count: { select: { attachments: true } },
      },
    }),
    Promise.all(Object.entries(filters).map(async ([k, w]) => [k, await prisma.meeting.count({ where: { AND: [base, w] } })] as const)),
    isManager ? getVisibleOwners(scopeUser, teamIds) : Promise.resolve([]),
    prisma.meeting.count({ where: { AND: [base, WORKSHOPS_SCHEDULED, { scheduledAt: { gte: range.start, lte: endOfIstDay(scheduledUntil(range.to, istDateString())) } }] } }),
  ]);
  const countOf = Object.fromEntries(counts);
  const opps = view === "done" && items.length
    ? await prisma.opportunity.findMany({ where: { prospectId: { in: [...new Set(items.map((a) => a.prospectId))] } }, select: { prospectId: true, createdAt: true, stage: true } })
    : [];
  const sum = workshopSummary(items, opps);

  const link = (over: Partial<P>) => {
    const sp = new URLSearchParams();
    const merged: P = { view, format: formatParam, owner: params.owner, q, ...(dated ? { from: range.from, to: range.to } : {}), ...over };
    for (const [k, v] of Object.entries(merged)) if (v) sp.set(k, v);
    return `/workshops?${sp}`;
  };

  const byPerson = new Map<string, { name: string; workshops: number; students: number; paid: number; fee: number; positive: number }>();
  for (const a of items) {
    const r = byPerson.get(a.owner.id) ?? { name: a.owner.name, workshops: 0, students: 0, paid: 0, fee: 0, positive: 0 };
    r.workshops++;
    r.students += a.workshopStudents ?? 0;
    if (a.workshopFormat === PAID) { r.paid++; r.fee += a.workshopFee ?? 0; }
    if (a.outcome && POSITIVE_WORKSHOP_OUTCOMES.includes(a.outcome)) r.positive++;
    byPerson.set(a.owner.id, r);
  }

  const tabs: [string, string][] = [
    ["done", "Conducted"], ["upcoming", "Upcoming"], ["overdue", "Outcome pending"],
    ...(reviewer ? [["review", "Needs review"] as [string, string]] : []), ["cancelled", "Cancelled"],
  ];
  const searchPlaceholder = "Search school, city, trainer, outcome…";

  return (
    <>
      <PageHeader title="Workshops" subtitle={isManager ? "Robotics & AI workshops conducted by your team" : "Your Robotics & AI workshops in schools"}
        actions={can(user.role, "prospects.edit") && (
          <Link href="/workshops/new" className="btn-primary"><Icon name="plus" /> New workshop</Link>
        )} />

      <div className="mb-3 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm">
        {tabs.map(([k, label]) => (
          <Link key={k} href={link({ view: k })} className={`tap whitespace-nowrap rounded-md px-3 py-1.5 ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
            {label} <span className="text-xs text-slate-400">{countOf[k]}</span>
          </Link>
        ))}
      </div>
      <div className="mb-3 flex gap-1 text-sm" aria-label="Free or paid">
        {([["", "All"], ["free", "Free demo"], ["paid", "Paid"]] as const).map(([k, label]) => (
          <Link key={k} href={link({ format: k })}
            className={`tap rounded-full px-3 py-1 ring-1 ${formatParam === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-600 ring-slate-200"}`}>
            {label}
          </Link>
        ))}
      </div>

      {dated ? (
        <RangeFilter basePath="/workshops" from={range.from} to={range.to} owner={params.owner} owners={isManager ? owners : undefined}
          q={q} searchPlaceholder={searchPlaceholder} extra={{ view, format: formatParam || undefined }} />
      ) : (
        <form className="card mb-4 flex flex-wrap gap-2 p-3 sm:flex-nowrap">
          <input type="hidden" name="view" value={view} />
          {formatParam && <input type="hidden" name="format" value={formatParam} />}
          <input name="q" type="search" defaultValue={q} aria-label="Search workshops" placeholder={searchPlaceholder} className="input w-full sm:flex-1" />
          {isManager && (
            <SearchSelect name="owner" defaultValue={params.owner ?? ""} className="input min-w-[10rem] flex-1 sm:flex-none">
              <option value="">Everyone</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SearchSelect>
          )}
          <button className="btn-secondary">Apply</button>
        </form>
      )}

      {view === "done" && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Scheduled" value={scheduledInRange} hint={`${countOf.upcoming ?? 0} upcoming · ${countOf.overdue ?? 0} outcome pending`} />
          <StatCard label="Completed" value={sum.workshops} hint={`${sum.schools} schools · ${sum.free} free, ${sum.paid} paid`} />
          <StatCard label="Students reached" value={sum.students.toLocaleString("en-IN")} hint={`${sum.teachers} teachers`} />
          <StatCard label="Workshop fees" value={formatINR(sum.feeCollected)} hint={`from ${sum.paid} paid workshop${sum.paid === 1 ? "" : "s"}`} />
          <StatCard label="Led to a deal" value={sum.oppRate == null ? "—" : `${sum.oppRate}%`}
            hint={`${sum.schoolsWithOpp} of ${sum.schools} schools · ${sum.schoolsWon} won`} />
        </div>
      )}

      {view === "done" && isManager && byPerson.size > 0 && (
        <div className="mb-6">
          <Section title="By salesperson">
            <div className="scroll-x overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr><th className="th">Salesperson</th><th className="th text-right">Workshops</th><th className="th text-right">Students</th><th className="th text-right">Paid</th><th className="th text-right">Fees</th><th className="th text-right">Positive</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {[...byPerson.entries()].sort((a, b) => b[1].workshops - a[1].workshops).map(([id, r]) => (
                    <tr key={id}>
                      <td className="td"><Link className="hover:text-brand-600" href={link({ owner: id })}>{r.name}</Link></td>
                      <td className="td text-right tabular-nums">{r.workshops}</td>
                      <td className="td text-right tabular-nums">{r.students.toLocaleString("en-IN")}</td>
                      <td className="td text-right tabular-nums">{r.paid}</td>
                      <td className="td text-right tabular-nums">{formatINR(r.fee)}</td>
                      <td className="td text-right tabular-nums">{r.positive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      <Section title={`${items.length} workshop${items.length === 1 ? "" : "s"}`}>
        {items.length === 0 ? <Empty>No workshops here{dated ? " in this period" : ""}.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {items.map((a) => (
              <li key={a.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className={`badge mr-1.5 ${a.workshopFormat === PAID ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-violet-50 text-violet-700 ring-violet-200"}`}>
                      {a.workshopFormat === PAID ? `Paid ${formatINR(a.workshopFee)}` : "Free demo"}
                    </span>
                    <Link href={`/workshops/${a.id}`} className="font-medium hover:text-brand-600">{a.prospect.schoolName}</Link>
                    {a.prospect.city && <span className="text-xs text-slate-500"> · {a.prospect.city}</span>}
                    <div className="text-xs text-slate-600">
                      {a.workshopTopic ?? a.meetingType}{a.mode !== "In-person" ? ` · ${a.mode}` : ""}
                      {a.workshopStudents != null && ` · ${a.workshopStudents} ${a.status === "Completed" ? "students" : "expected"}`}
                      {a.status === "Completed" && ` · ${a.outcome ?? "No outcome"}`}
                      {a.workshopFeedback ? ` · feedback ${a.workshopFeedback.toLowerCase()}` : ""}
                      {a.workshopTrainer ? ` · trainer ${a.workshopTrainer}` : ""}
                      {a.reviewedById ? " · reviewed" : ""}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    {formatDate(a.scheduledAt)} {formatTime(a.checkInAt ?? a.scheduledAt)}{isManager && ` · ${a.owner.name}`}
                    <div className="mt-0.5 flex flex-wrap justify-end gap-2">
                      {a.status !== "Completed" && <span className={`badge ${STATUS_STYLE[a.status]}`}>{view === "overdue" ? "Outcome pending" : a.status}</span>}
                      {a._count.attachments > 0 && <span>{a._count.attachments} photo{a._count.attachments > 1 ? "s" : ""}</span>}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
