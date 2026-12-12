import Link from "next/link";
import { PageHeader, Section, Empty } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere } from "@/lib/scope";
import { formatDateTime } from "@/lib/format";
import { getVisibleOwners } from "@/server/queries";
import type { Prisma } from "@prisma/client";
import { SearchSelect } from "@/components/SearchSelect";

const STATUS_STYLE: Record<string, string> = {
  Scheduled: "bg-sky-50 text-sky-700 ring-sky-200",
  Completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
};

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ view?: string; owner?: string; q?: string }> }) {
  const { view = "upcoming", owner, q: rawQ } = await searchParams;
  const q = rawQ?.trim();
  const { user, scopeUser, teamIds } = await getScope();
  const reviewer = can(user.role, "meetings.review");
  const isManager = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const now = new Date();
  const filters: Record<string, Prisma.MeetingWhereInput> = {
    upcoming: { status: "Scheduled", scheduledAt: { gte: new Date(now.getTime() - 2 * 3600e3) } },
    overdue: { status: "Scheduled", scheduledAt: { lt: new Date(now.getTime() - 2 * 3600e3) } },
    completed: { status: "Completed" },
    review: { status: "Completed", reviewedById: null, NOT: { ownerId: user.id } },
    cancelled: { status: "Cancelled" },
  };
  const base: Prisma.MeetingWhereInput = { AND: [activityScopeWhere(scopeUser, teamIds, "ownerId"), owner ? { ownerId: owner } : {},
    q ? { OR: [
      { title: { contains: q, mode: "insensitive" } },
      { prospect: { schoolName: { contains: q, mode: "insensitive" } } },
      { prospect: { crmId: { contains: q, mode: "insensitive" } } },
      { prospect: { city: { contains: q, mode: "insensitive" } } },
      { owner: { name: { contains: q, mode: "insensitive" } } },
      { meetingType: { contains: q, mode: "insensitive" } },
    ] } : {}] };
  const [meetings, counts, owners] = await Promise.all([
    prisma.meeting.findMany({
      where: { AND: [base, filters[view] ?? filters.upcoming] },
      orderBy: { scheduledAt: view === "upcoming" ? "asc" : "desc" }, take: 300,
      include: { prospect: { select: { id: true, schoolName: true, city: true } }, owner: { select: { name: true } } },
    }),
    Promise.all(Object.entries(filters).map(async ([k, w]) => [k, await prisma.meeting.count({ where: { AND: [base, w] } })] as const)),
    isManager ? getVisibleOwners(scopeUser, teamIds) : Promise.resolve([]),
  ]);
  const countOf = Object.fromEntries(counts);
  const tabs: [string, string][] = [["upcoming", "Upcoming"], ["overdue", "Outcome pending"], ["completed", "Completed"], ...(reviewer ? [["review", "Needs review"] as [string, string]] : []), ["cancelled", "Cancelled"]];
  return (
    <>
      <PageHeader title="Meetings" subtitle={isManager ? "Meetings across your team" : "Your meetings with schools"}
        actions={can(user.role, "prospects.edit") && <Link href="/meetings/new" className="btn-primary"><Icon name="plus" /> Schedule meeting</Link>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm">
          {tabs.map(([k, label]) => (
            <Link key={k} href={`?${new URLSearchParams({ view: k, ...(owner ? { owner } : {}), ...(q ? { q } : {}) })}`} className={`tap whitespace-nowrap rounded-md px-3 py-1.5 ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
              {label} <span className="text-xs text-slate-400">{countOf[k]}</span>
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap gap-2 sm:flex-nowrap">
          <input type="hidden" name="view" value={view} />
          <input name="q" type="search" defaultValue={q} aria-label="Search meetings"
            placeholder={isManager ? "Search school, title, salesperson…" : "Search school, title, city…"} className="input w-full sm:w-64" />
          {isManager && (
            <SearchSelect name="owner" defaultValue={owner ?? ""} className="input min-w-[10rem] flex-1 sm:flex-none">
              <option value="">Everyone</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SearchSelect>
          )}
          <button className="btn-secondary">Search</button>
          {(q || owner) && <Link href={`?view=${view}`} className="btn-ghost">Clear</Link>}
        </form>
      </div>
      <Section title={`${meetings.length} meeting${meetings.length === 1 ? "" : "s"}`}>
        {meetings.length === 0 ? <Empty>{q ? `No meetings match “${q}”.` : "No meetings here."}</Empty> : (
          <ul className="divide-y divide-slate-100">
            {meetings.map((m) => (
              <li key={m.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div>
                  <Link href={`/meetings/${m.id}`} className="font-medium hover:text-brand-600">{m.title}</Link>
                  <div className="text-xs text-slate-500">{m.prospect.schoolName} · {m.meetingType} · {m.mode}{isManager && ` · ${m.owner.name}`}</div>
                  {m.outcome && <div className="text-xs text-slate-700">Outcome: {m.outcome}{m.reviewedById && " · reviewed"}</div>}
                </div>
                <div className="flex flex-col items-end gap-1 text-xs text-slate-500">
                  <span className={`badge ${STATUS_STYLE[m.status]}`}>{view === "overdue" ? "Outcome pending" : m.status}</span>
                  {formatDateTime(m.scheduledAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
