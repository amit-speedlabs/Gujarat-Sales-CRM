import { wonSummary } from "@/lib/won-details";
import Link from "next/link";
import { FilterToggle } from "@/components/FilterToggle";
import type { Prisma } from "@prisma/client";
import { PageHeader, Section, StatCard, Empty } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere } from "@/lib/scope";
import { APPROVAL_STYLE, OPEN_OPP_STAGES, OPP_STAGES } from "@/lib/opportunity";
import { formatDate, formatINR } from "@/lib/format";
import { getVisibleOwners } from "@/server/queries";
import { SearchSelect } from "@/components/SearchSelect";

type P = { stage?: string; owner?: string; programme?: string; approval?: string; q?: string; view?: string };

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const view = params.view ?? "open";
  const q = params.q?.trim();
  const { user, scopeUser, teamIds } = await getScope();
  const isManager = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const base: Prisma.OpportunityWhereInput = activityScopeWhere(scopeUser, teamIds, "ownerId");
  const where: Prisma.OpportunityWhereInput = {
    AND: [
      base,
      view === "open" ? { stage: { in: OPEN_OPP_STAGES } } : view === "won" ? { stage: "Won" } : view === "lost" ? { stage: "Lost" } : {},
      params.stage ? { stage: params.stage } : {},
      params.owner ? { ownerId: params.owner } : {},
      params.approval ? { approvalStatus: params.approval } : {},
      params.programme ? { lines: { some: { programmeId: params.programme } } } : {},
      q ? { OR: [
        { name: { contains: q, mode: "insensitive" } },
        { oppId: { contains: q, mode: "insensitive" } },
        { prospect: { schoolName: { contains: q, mode: "insensitive" } } },
        { prospect: { crmId: { contains: q, mode: "insensitive" } } },
        { prospect: { city: { contains: q, mode: "insensitive" } } },
        { owner: { name: { contains: q, mode: "insensitive" } } },
      ] } : {},
    ],
  };
  const fyStart = new Date(new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1, 3, 1);
  const [opps, openAgg, wonAgg, pending, programmes, owners, byProgramme] = await Promise.all([
    prisma.opportunity.findMany({
      where, orderBy: [{ expectedCloseDate: "asc" }, { amount: "desc" }], take: 300,
      include: { prospect: { select: { schoolName: true, city: true } }, owner: { select: { name: true } }, lines: { include: { programme: { select: { name: true, code: true } } } } },
    }),
    prisma.opportunity.findMany({ where: { AND: [base, { stage: { in: OPEN_OPP_STAGES } }] }, select: { amount: true, probability: true } }),
    prisma.opportunity.aggregate({ where: { AND: [base, { stage: "Won", closedAt: { gte: fyStart } }] }, _sum: { amount: true }, _count: true }),
    prisma.opportunity.count({ where: { AND: [base, { approvalStatus: "Pending" }] } }),
    prisma.programme.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    isManager ? getVisibleOwners(scopeUser, teamIds) : Promise.resolve([]),
    prisma.opportunityLine.groupBy({ by: ["programmeId"], where: { opportunity: { AND: [base, { stage: { in: OPEN_OPP_STAGES } }] } }, _sum: { amount: true } }),
  ]);
  const pipeline = openAgg.reduce((a, o) => a + o.amount, 0);
  const weighted = openAgg.reduce((a, o) => a + (o.amount * o.probability) / 100, 0);
  const tabs = [["open", "Open"], ["won", "Won"], ["lost", "Lost"], ["all", "All"]];
  const progName = new Map(programmes.map((p) => [p.id, p.name]));
  const maxProg = Math.max(1, ...byProgramme.map((b) => b._sum.amount ?? 0));

  return (
    <>
      <PageHeader title="Opportunities" subtitle="Programme-wise deals with value and expected close dates"
        actions={can(user.role, "prospects.edit") && <Link href="/opportunities/new" className="btn-primary"><Icon name="plus" /> New opportunity</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open pipeline" value={formatINR(pipeline)} hint={`${openAgg.length} open`} />
        <StatCard label="Weighted pipeline" value={formatINR(weighted)} />
        <StatCard label="Won this FY" value={formatINR(wonAgg._sum.amount ?? 0)} hint={`${wonAgg._count} deals`} />
        <StatCard label="Awaiting approval" value={pending} href="/opportunities?view=all&approval=Pending" />
      </div>

      {byProgramme.length > 0 && (
        <div className="mb-6">
          <Section title="Open pipeline by programme">
            <ul className="space-y-2">
              {byProgramme.sort((a, b) => (b._sum.amount ?? 0) - (a._sum.amount ?? 0)).map((b) => (
                <li key={b.programmeId} className="grid grid-cols-[9rem_1fr_6rem] items-center gap-3 text-sm sm:grid-cols-[12rem_1fr_7rem]">
                  <span className="truncate text-slate-600">{progName.get(b.programmeId)}</span>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${((b._sum.amount ?? 0) / maxProg) * 100}%` }} /></div>
                  <span className="text-right tabular-nums">{formatINR(b._sum.amount ?? 0)}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      <form className="card mb-4 grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={params.q} placeholder={isManager ? "Search name, city, OPP ID, salesperson…" : "Search name, city, OPP ID…"} type="search" className="input col-span-2" />
        <FilterToggle active={[params.stage, params.programme, params.approval, params.owner].filter(Boolean).length}>
        <SearchSelect name="stage" defaultValue={params.stage ?? ""} className="input"><option value="">All stages</option>{OPP_STAGES.map((s) => <option key={s.name}>{s.name}</option>)}</SearchSelect>
        <SearchSelect name="programme" defaultValue={params.programme ?? ""} className="input"><option value="">All programmes</option>{programmes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SearchSelect>
        <SearchSelect name="approval" defaultValue={params.approval ?? ""} className="input"><option value="">Any approval</option>{Object.keys(APPROVAL_STYLE).map((a) => <option key={a}>{a}</option>)}</SearchSelect>
        {isManager ? (
          <SearchSelect name="owner" defaultValue={params.owner ?? ""} className="input"><option value="">Everyone</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</SearchSelect>
        ) : <span />}
        </FilterToggle>
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 sm:col-span-3 lg:col-span-6">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
            {tabs.map(([k, label]) => <Link key={k} href={`?${new URLSearchParams({ view: k, ...(q ? { q } : {}) })}`} className={`tap rounded-md px-3 py-1 ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>)}
          </div>
          <div className="flex gap-2"><Link href="/opportunities" className="btn-ghost">Clear</Link><button className="btn-secondary">Apply</button></div>
        </div>
      </form>

      {opps.length === 0 ? <div className="card"><Empty>No opportunities match.</Empty></div> : (
        <>
        {/* Phones: a card per deal. */}
        <div className="space-y-2 md:hidden">
          {opps.map((o) => {
            const overdue = o.expectedCloseDate && o.expectedCloseDate < new Date() && OPEN_OPP_STAGES.includes(o.stage);
            return (
              <Link key={o.id} href={`/opportunities/${o.id}`} className="card block p-3 active:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 font-medium text-slate-900">{o.prospect.schoolName}</div>
                  <div className="shrink-0 font-semibold tabular-nums text-slate-900">{formatINR(o.amount)}</div>
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{o.oppId} · {o.lines.map((l) => l.programme.code ?? l.programme.name).join(", ") || "No programmes"}</div>
                {o.stage === "Won" && o.studentsSigned ? <div className="mt-0.5 text-xs text-emerald-700">{wonSummary(o.studentsSigned, o.amount)}</div> : null}
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="badge bg-slate-50 text-slate-700 ring-slate-200">{o.stage} · {o.probability}%</span>
                  <span className={`badge ${APPROVAL_STYLE[o.approvalStatus]}`}>{o.approvalStatus}</span>
                  <span className={overdue ? "font-medium text-rose-600" : "text-slate-500"}>Close {formatDate(o.expectedCloseDate)}</span>
                  <span className="text-slate-500">· {o.owner.name}</span>
                </div>
              </Link>
            );
          })}
        </div>
        <div className="card scroll-x hidden overflow-x-auto md:block">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50"><tr>
              <th className="th">Opportunity</th><th className="th">Programmes</th><th className="th">Stage</th><th className="th">Approval</th>
              <th className="th text-right">Value</th><th className="th">Close</th><th className="th">Owner</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {opps.map((o) => {
                const overdue = o.expectedCloseDate && o.expectedCloseDate < new Date() && OPEN_OPP_STAGES.includes(o.stage);
                return (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="td"><Link href={`/opportunities/${o.id}`} className="font-medium hover:text-brand-600">{o.prospect.schoolName}</Link><div className="text-xs text-slate-500">{o.oppId} · {o.name}</div></td>
                    <td className="td max-w-[14rem] text-xs">{o.lines.map((l) => l.programme.code ?? l.programme.name).join(", ")}</td>
                    <td className="td whitespace-nowrap">{o.stage} <span className="text-xs text-slate-400">{o.probability}%</span></td>
                    <td className="td"><span className={`badge ${APPROVAL_STYLE[o.approvalStatus]}`}>{o.approvalStatus}</span></td>
                    <td className="td text-right tabular-nums">{formatINR(o.amount)}{o.stage === "Won" && o.studentsSigned ? <div className="whitespace-nowrap text-xs text-emerald-700">{wonSummary(o.studentsSigned, o.amount)}</div> : null}</td>
                    <td className={`td whitespace-nowrap text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-500"}`}>{formatDate(o.expectedCloseDate)}</td>
                    <td className="td">{o.owner.name}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </>
  );
}
