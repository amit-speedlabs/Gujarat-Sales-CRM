import Link from "next/link";
import { FIELD_VISITS_DONE } from "@/lib/activity";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, ROLES, isRole } from "@/lib/roles";
import { redirect } from "next/navigation";

export default async function TeamPage() {
  const { user, teamIds } = await getScope();
  const manage = can(user.role, "users.manage");
  if (!manage && !can(user.role, "team.view")) redirect("/?denied=1");
  const orgWide = manage || can(user.role, "prospects.viewAll");
  const [users, counts, visits] = await Promise.all([
    prisma.user.findMany({
      where: orgWide ? {} : { id: { in: teamIds } },
      include: { manager: { select: { name: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.prospect.groupBy({ by: ["assignedToId"], where: { isActive: true }, _count: true }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ...FIELD_VISITS_DONE, scheduledAt: { gte: new Date(Date.now() - 30 * 864e5) } }, _count: true }),
  ]);
  return (
    <>
      <PageHeader title="Team Management" subtitle={orgWide ? "All users and reporting lines" : "Your reporting team"}
        actions={manage && <Link href="/team/new" className="btn-primary"><Icon name="plus" /> Add user</Link>} />
      {/* Phones: a card per person. */}
      <div className="space-y-2 md:hidden">
        {users.map((u) => {
          const body = (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{u.name}</div>
                  <div className="truncate text-xs text-slate-500">{u.email}</div>
                </div>
                {u.isActive ? <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200">Active</span> : <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Inactive</span>}
              </div>
              <div className="mt-2 text-sm text-slate-700">{isRole(u.role) ? ROLES[u.role] : u.role}{u.manager ? <span className="text-slate-500"> · reports to {u.manager.name}</span> : null}</div>
              <div className="mt-1 text-xs text-slate-500">
                {counts.find((c) => c.assignedToId === u.id)?._count ?? 0} prospects · {visits.find((c) => c.ownerId === u.id)?._count ?? 0} visits in 30 days
                {u.states ? ` · ${u.states.split(",").filter(Boolean).join(", ")}` : ""}
              </div>
            </>
          );
          return manage
            ? <Link key={u.id} href={`/team/${u.id}`} className={`card block p-3 active:bg-slate-50 ${u.isActive ? "" : "opacity-60"}`}>{body}</Link>
            : <div key={u.id} className={`card p-3 ${u.isActive ? "" : "opacity-60"}`}>{body}</div>;
        })}
      </div>
      <div className="card scroll-x hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50"><tr>
            <th className="th">Name</th><th className="th">Role</th><th className="th">Reports to</th><th className="th">States</th>
            <th className="th text-right">Prospects</th><th className="th text-right">Visits (30d)</th><th className="th">Status</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className={u.isActive ? "" : "opacity-50"}>
                <td className="td">
                  {manage ? <Link href={`/team/${u.id}`} className="font-medium hover:text-brand-600">{u.name}</Link> : <span className="font-medium">{u.name}</span>}
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="td">{isRole(u.role) ? ROLES[u.role] : u.role}</td>
                <td className="td">{u.manager?.name ?? "—"}</td>
                <td className="td text-xs">{u.states.split(",").filter(Boolean).join(", ") || "—"}</td>
                <td className="td text-right tabular-nums">{counts.find((c) => c.assignedToId === u.id)?._count ?? 0}</td>
                <td className="td text-right tabular-nums">{visits.find((c) => c.ownerId === u.id)?._count ?? 0}</td>
                <td className="td">{u.isActive ? <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200">Active</span> : <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Inactive</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
