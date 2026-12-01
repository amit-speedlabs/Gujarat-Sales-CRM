import Link from "next/link";
import { PageHeader, Section, StatCard, StageBadge, Empty } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, ROLES, isRole } from "@/lib/roles";
import { prospectScopeWhere } from "@/lib/scope";
import { OPPORTUNITY_STAGES } from "@/lib/constants";
import { formatDateTime, formatINR } from "@/lib/format";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const scope = { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] };
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const isField = !can(user.role, "team.view") && !can(user.role, "prospects.viewAll");

  const [stages, byStage, total, newThisMonth, hot, openOpps, overdue, upcoming, visitsWeek, recent] = await Promise.all([
    prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.prospect.groupBy({ by: ["stageId"], where: scope, _count: true, _sum: { estimatedPotential: true } }),
    prisma.prospect.count({ where: scope }),
    prisma.prospect.count({ where: { ...scope, createdAt: { gte: monthStart } } }),
    prisma.prospect.count({ where: { ...scope, priority: "Hot" } }),
    prisma.prospect.aggregate({ where: { ...scope, stage: { name: { in: OPPORTUNITY_STAGES } } }, _count: true, _sum: { estimatedPotential: true } }),
    prisma.followUp.count({ where: { status: "Open", dueAt: { lt: new Date() }, assignedToId: isField ? user.id : { in: teamIds } } }),
    prisma.followUp.findMany({
      where: { status: "Open", assignedToId: isField ? user.id : { in: teamIds } },
      orderBy: { dueAt: "asc" }, take: 6,
      include: { prospect: { select: { id: true, schoolName: true } }, assignedTo: { select: { name: true } } },
    }),
    prisma.visit.count({ where: { visitDate: { gte: weekAgo }, ...(can(user.role, "prospects.viewAll") ? {} : { userId: { in: teamIds } }) } }),
    prisma.statusHistory.findMany({
      where: { prospect: scope }, orderBy: { createdAt: "desc" }, take: 6,
      include: { prospect: { select: { id: true, schoolName: true } }, toStage: true, changedBy: { select: { name: true } } },
    }),
  ]);
  const won = stages.find((s) => s.isWon);
  const wonCount = byStage.find((b) => b.stageId === won?.id)?._count ?? 0;
  const max = Math.max(1, ...byStage.map((b) => b._count));

  return (
    <>
      {denied && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">You don&apos;t have access to that page.</div>}
      <PageHeader
        title={`Hello, ${user.name.split(" ")[0]}`}
        subtitle={`${isRole(user.role) ? ROLES[user.role] : user.role} dashboard · ${can(user.role, "prospects.viewAll") ? "organisation-wide" : isField ? "your pipeline" : "your team"}`}
        actions={can(user.role, "prospects.create") && <Link href="/prospects/new" className="btn-primary"><Icon name="plus" /> Add New Prospect</Link>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Prospects" value={total} hint={`${newThisMonth} new this month`} href={isField ? "/prospects" : "/schools"} />
        <StatCard label="Hot leads" value={hot} />
        <StatCard label="Open opportunities" value={openOpps._count} hint={formatINR(openOpps._sum.estimatedPotential ?? 0)} href="/opportunities" />
        <StatCard label="Won" value={wonCount} hint={total ? `${Math.round((wonCount / total) * 100)}% conversion` : undefined} />
        <StatCard label="Overdue follow-ups" value={overdue} href="/followups" />
        <StatCard label="Visits (7 days)" value={visitsWeek} href="/visits" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Pipeline by stage" actions={can(user.role, "pipeline.view") && <Link href="/pipeline" className="text-xs font-medium text-brand-600">Open pipeline</Link>}>
            <ul className="space-y-2">
              {stages.map((s) => {
                const c = byStage.find((b) => b.stageId === s.id)?._count ?? 0;
                return (
                  <li key={s.id} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_3rem]">
                    <span className="truncate text-slate-600">{s.name}</span>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(c / max) * 100}%` }} /></div>
                    <span className="text-right font-medium tabular-nums">{c}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Upcoming follow-ups">
            {upcoming.length === 0 ? <Empty>Nothing scheduled.</Empty> : (
              <ul className="space-y-3">
                {upcoming.map((f) => (
                  <li key={f.id} className="text-sm">
                    <Link href={`/prospects/${f.prospect.id}`} className="font-medium hover:text-brand-600">{f.title}</Link>
                    <div className={`text-xs ${f.dueAt < new Date() ? "text-rose-600" : "text-slate-500"}`}>{f.prospect.schoolName} · {formatDateTime(f.dueAt)}{!isField && ` · ${f.assignedTo.name}`}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Recent status changes">
            {recent.length === 0 ? <Empty>No activity yet.</Empty> : (
              <ul className="space-y-3">
                {recent.map((r) => (
                  <li key={r.id} className="text-sm">
                    <Link href={`/prospects/${r.prospect.id}`} className="font-medium hover:text-brand-600">{r.prospect.schoolName}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><StageBadge name={r.toStage.name} color={r.toStage.color} /> {r.changedBy.name} · {formatDateTime(r.createdAt)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
