import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { PageHeader, Section, Empty } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { RescheduleTask } from "@/components/RescheduleTask";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere } from "@/lib/scope";
import { endOfIstDay, formatDateTime, istDateString, startOfIstDay } from "@/lib/format";
import { setFollowUpStatus } from "@/server/prospect-actions";
import { getVisibleOwners } from "@/server/queries";
import { SearchSelect } from "@/components/SearchSelect";

const PRIORITY_STYLE: Record<string, string> = {
  High: "bg-rose-50 text-rose-700 ring-rose-200", Normal: "bg-slate-100 text-slate-600 ring-slate-200", Low: "bg-sky-50 text-sky-700 ring-sky-200",
};

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ view?: string; owner?: string; type?: string }> }) {
  const { view = "today", owner, type } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const team = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const now = new Date();
  const today = istDateString();
  const filters: Record<string, Prisma.FollowUpWhereInput> = {
    today: { status: "Open", dueAt: { lte: endOfIstDay(today) } },
    overdue: { status: "Open", dueAt: { lt: startOfIstDay(today) } },
    upcoming: { status: "Open", dueAt: { gt: endOfIstDay(today) } },
    done: { status: { in: ["Done", "Cancelled"] } },
  };
  const base: Prisma.FollowUpWhereInput = {
    AND: [
      team ? activityScopeWhere(scopeUser, teamIds, "assignedToId") : { assignedToId: user.id },
      owner ? { assignedToId: owner } : {},
      type ? { type } : {},
    ],
  };
  const [items, counts, owners] = await Promise.all([
    prisma.followUp.findMany({
      where: { AND: [base, filters[view] ?? filters.today] },
      orderBy: view === "done" ? { completedAt: "desc" } : [{ dueAt: "asc" }],
      take: 300,
      include: { prospect: { select: { id: true, schoolName: true, city: true } }, assignedTo: { select: { name: true } } },
    }),
    Promise.all(Object.entries(filters).map(async ([k, w]) => [k, await prisma.followUp.count({ where: { AND: [base, w] } })] as const)),
    team ? getVisibleOwners(scopeUser, teamIds) : Promise.resolve([]),
  ]);
  const countOf = Object.fromEntries(counts);
  const tabs = [["today", "Due today"], ["overdue", "Overdue"], ["upcoming", "Upcoming"], ["done", "Closed"]];
  const qs = (k: string) => `?view=${k}${owner ? `&owner=${owner}` : ""}${type ? `&type=${type}` : ""}`;
  return (
    <>
      <PageHeader title="Follow-ups & Tasks" subtitle={team ? "Your team's follow-ups" : "Your follow-ups"}
        actions={can(user.role, "prospects.edit") && <Link href="/followups/new" className="btn-primary"><Icon name="plus" /> New task</Link>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm">
          {tabs.map(([k, label]) => (
            <Link key={k} href={qs(k)} className={`tap whitespace-nowrap rounded-md px-3 py-1.5 ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
              {label} <span className={`text-xs ${k === "overdue" && countOf[k] ? "text-rose-600" : "text-slate-400"}`}>{countOf[k]}</span>
            </Link>
          ))}
        </div>
        {team && (
          <form className="flex gap-2">
            <input type="hidden" name="view" value={view} />
            <SearchSelect name="owner" defaultValue={owner ?? ""} className="input">
              <option value="">Everyone</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SearchSelect>
            <button className="btn-secondary">Filter</button>
          </form>
        )}
      </div>
      <Section title={`${items.length} item${items.length === 1 ? "" : "s"}`}>
        {items.length === 0 ? <Empty>Nothing here.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {items.map((f) => (
              <li key={f.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={f.status === "Open" ? "font-medium" : "text-slate-400 line-through"}>{f.title}</span>
                    {f.priority !== "Normal" && <span className={`badge ${PRIORITY_STYLE[f.priority]}`}>{f.priority}</span>}
                  </div>
                  <div className="text-xs text-slate-500">
                    <Link href={`/prospects/${f.prospect.id}`} className="hover:text-brand-600">{f.prospect.schoolName}</Link>
                    {" · "}{f.type} · <span className={f.status === "Open" && f.dueAt < now ? "font-medium text-rose-600" : ""}>{formatDateTime(f.dueAt)}</span>
                    {team && ` · ${f.assignedTo.name}`}{f.status !== "Open" && ` · ${f.status}`}
                  </div>
                  {f.notes && <div className="mt-0.5 whitespace-pre-line text-xs text-slate-600">{f.notes}</div>}
                </div>
                {f.status === "Open" && (
                  <div className="flex flex-wrap items-center gap-1">
                    <form action={setFollowUpStatus} className="flex gap-1">
                      <input type="hidden" name="id" value={f.id} />
                      <button name="status" value="Done" className="btn-secondary px-2 py-1 text-xs">Done</button>
                      <button name="status" value="Cancelled" className="btn-ghost px-2 py-1 text-xs">Cancel</button>
                    </form>
                    <RescheduleTask id={f.id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
