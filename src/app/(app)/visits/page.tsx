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
import { KIND_MEETING, KIND_VISIT } from "@/lib/constants";
import { isInPerson } from "@/lib/activity";
import { formatDate, formatTime, mapsLink, resolveRange } from "@/lib/format";
import { getVisibleOwners } from "@/server/queries";

type P = { view?: string; kind?: string; from?: string; to?: string; owner?: string; q?: string };

const STATUS_STYLE: Record<string, string> = {
  Scheduled: "bg-sky-50 text-sky-700 ring-sky-200",
  Completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
};
const KIND_STYLE: Record<string, string> = {
  [KIND_VISIT]: "bg-amber-50 text-amber-800 ring-amber-200",
  [KIND_MEETING]: "bg-indigo-50 text-indigo-700 ring-indigo-200",
};
const KIND_PARAM: Record<string, string> = { visit: KIND_VISIT, meeting: KIND_MEETING };

export default async function VisitsAndMeetingsPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const view = ["done", "upcoming", "overdue", "review", "cancelled"].includes(params.view ?? "") ? params.view! : "done";
  const kindParam = KIND_PARAM[params.kind ?? ""] ? params.kind! : "";
  const q = params.q?.trim();
  const { user, scopeUser, teamIds } = await getScope();
  const reviewer = can(user.role, "meetings.review");
  const isManager = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const range = resolveRange(params, isManager ? "today" : "week");
  const dated = view === "done" || view === "cancelled";
  const now = new Date();
  const grace = new Date(now.getTime() - 2 * 3600e3);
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
      activityScopeWhere(scopeUser, teamIds, "ownerId"),
      params.owner ? { ownerId: params.owner } : {},
      kindParam ? { kind: KIND_PARAM[kindParam] } : { kind: { in: [KIND_VISIT, KIND_MEETING] } },
      q ? { OR: [
        { title: { contains: q, mode: "insensitive" } },
        { prospect: { schoolName: { contains: q, mode: "insensitive" } } },
        { prospect: { crmId: { contains: q, mode: "insensitive" } } },
        { prospect: { city: { contains: q, mode: "insensitive" } } },
        { owner: { name: { contains: q, mode: "insensitive" } } },
        { meetingType: { contains: q, mode: "insensitive" } },
        { kind: { contains: q, mode: "insensitive" } },
        { outcome: { contains: q, mode: "insensitive" } },
        { attendees: { contains: q, mode: "insensitive" } },
      ] } : {},
    ],
  };

  const [items, counts, owners] = await Promise.all([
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
  ]);
  const countOf = Object.fromEntries(counts);

  const link = (over: Partial<P>) => {
    const sp = new URLSearchParams();
    const merged: P = { view, kind: kindParam, owner: params.owner, q, ...(dated ? { from: range.from, to: range.to } : {}), ...over };
    for (const [k, v] of Object.entries(merged)) if (v) sp.set(k, v);
    return `/visits?${sp}`;
  };

  // Summary for the "Done" view
  const fieldVisits = items.filter((a) => a.kind === KIND_VISIT);
  const inPerson = items.filter((a) => isInPerson(a.mode));
  const gps = inPerson.filter((a) => a.checkInLat != null).length;
  const byPerson = new Map<string, { name: string; visits: number; meetings: number; schools: Set<string>; gps: number; photos: number }>();
  for (const a of items) {
    const r = byPerson.get(a.owner.id) ?? { name: a.owner.name, visits: 0, meetings: 0, schools: new Set(), gps: 0, photos: 0 };
    if (a.kind === KIND_VISIT) r.visits++; else r.meetings++;
    r.schools.add(a.prospect.id);
    if (a.checkInLat != null) r.gps++;
    r.photos += a._count.attachments;
    byPerson.set(a.owner.id, r);
  }

  const tabs: [string, string][] = [
    ["done", "Done"], ["upcoming", "Upcoming"], ["overdue", "Outcome pending"],
    ...(reviewer ? [["review", "Needs review"] as [string, string]] : []), ["cancelled", "Cancelled"],
  ];
  const searchPlaceholder = isManager ? "Search name, salesperson, outcome…" : "Search name, city, outcome…";

  return (
    <>
      <PageHeader title="Visits & Meetings" subtitle={isManager ? "Field visits and meetings across your team" : "Your field visits and meetings with schools and institutes"}
        actions={<>
          <Link href="/daily-report" className="btn-secondary"><Icon name="chat" /> Daily report</Link>
          {can(user.role, "prospects.edit") && <>
          <Link href="/visits/new?kind=meeting" className="btn-secondary"><Icon name="users" /> Schedule meeting</Link>
          <Link href="/visits/new" className="btn-primary"><Icon name="plus" /> Log visit</Link>
          </>}
        </>} />

      <div className="mb-3 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm">
        {tabs.map(([k, label]) => (
          <Link key={k} href={link({ view: k })} className={`tap whitespace-nowrap rounded-md px-3 py-1.5 ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
            {label} <span className="text-xs text-slate-400">{countOf[k]}</span>
          </Link>
        ))}
      </div>
      <div className="mb-3 flex gap-1 text-sm" aria-label="Type">
        {([["", "All"], ["visit", "Field visits"], ["meeting", "Meetings"]] as const).map(([k, label]) => (
          <Link key={k} href={link({ kind: k })}
            className={`tap rounded-full px-3 py-1 ring-1 ${kindParam === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-600 ring-slate-200"}`}>
            {label}
          </Link>
        ))}
      </div>

      {dated ? (
        <RangeFilter basePath="/visits" from={range.from} to={range.to} owner={params.owner} owners={isManager ? owners : undefined}
          q={q} searchPlaceholder={searchPlaceholder} extra={{ view, kind: kindParam || undefined }} />
      ) : (
        <form className="card mb-4 flex flex-wrap gap-2 p-3 sm:flex-nowrap">
          <input type="hidden" name="view" value={view} />
          {kindParam && <input type="hidden" name="kind" value={kindParam} />}
          <input name="q" type="search" defaultValue={q} aria-label="Search visits and meetings" placeholder={searchPlaceholder} className="input w-full sm:flex-1" />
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
          <StatCard label="Field visits" value={fieldVisits.length} />
          <StatCard label="Meetings held" value={items.length - fieldVisits.length} />
          <StatCard label="Places covered" value={new Set(items.map((a) => a.prospect.id)).size} />
          <StatCard label="GPS verified" value={inPerson.length ? `${Math.round((gps / inPerson.length) * 100)}%` : "—"} hint={`${gps} of ${inPerson.length} in person`} />
        </div>
      )}

      {view === "done" && isManager && byPerson.size > 0 && (
        <div className="mb-6">
          <Section title="By salesperson">
            <div className="scroll-x overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr><th className="th">Salesperson</th><th className="th text-right">Visits</th><th className="th text-right">Meetings</th><th className="th text-right">Schools</th><th className="th text-right">GPS check-ins</th><th className="th text-right">Photos</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {[...byPerson.entries()].sort((a, b) => b[1].visits + b[1].meetings - a[1].visits - a[1].meetings).map(([id, r]) => (
                    <tr key={id}>
                      <td className="td"><Link className="hover:text-brand-600" href={link({ owner: id })}>{r.name}</Link></td>
                      <td className="td text-right tabular-nums">{r.visits}</td>
                      <td className="td text-right tabular-nums">{r.meetings}</td>
                      <td className="td text-right tabular-nums">{r.schools.size}</td>
                      <td className="td text-right tabular-nums">{r.gps}</td>
                      <td className="td text-right tabular-nums">{r.photos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      <Section title={`${items.length} ${items.length === 1 ? "entry" : "entries"}`}>
        {items.length === 0 ? <Empty>Nothing here{dated ? " in this period" : ""}.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {items.map((a) => {
              const map = mapsLink(a.checkInLat, a.checkInLng);
              const person = isInPerson(a.mode);
              return (
                <li key={a.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className={`badge mr-1.5 ${KIND_STYLE[a.kind] ?? ""}`}>{a.kind}</span>
                      <Link href={`/visits/${a.id}`} className="font-medium hover:text-brand-600">{a.prospect.schoolName}</Link>
                      {a.prospect.city && <span className="text-xs text-slate-500"> · {a.prospect.city}</span>}
                      <div className="text-xs text-slate-600">
                        {a.title !== a.meetingType ? `${a.title} · ` : ""}{a.meetingType}{a.mode !== "In-person" ? ` · ${a.mode}` : ""}
                        {a.status === "Completed" && ` · ${a.outcome ?? "No outcome"}`}
                        {a.attendees ? ` · ${a.status === "Scheduled" ? "with" : "met"} ${a.attendees}` : ""}
                        {a.reviewedById ? " · reviewed" : ""}
                      </div>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                      {formatDate(a.scheduledAt)} {formatTime(a.checkInAt ?? a.scheduledAt)}{isManager && ` · ${a.owner.name}`}
                      <div className="mt-0.5 flex flex-wrap justify-end gap-2">
                        {a.status !== "Completed" ? (
                          <span className={`badge ${STATUS_STYLE[a.status]}`}>{view === "overdue" ? "Outcome pending" : a.status}</span>
                        ) : person ? (
                          map ? <a href={map} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">GPS ✓</a> : <span className="text-amber-700">No GPS</span>
                        ) : null}
                        {a._count.attachments > 0 && <span>{a._count.attachments} photo{a._count.attachments > 1 ? "s" : ""}</span>}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
