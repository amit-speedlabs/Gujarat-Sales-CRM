import Link from "next/link";
import { PageHeader, PriorityBadge } from "@/components/ui";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { prospectScopeWhere } from "@/lib/scope";
import { formatINR } from "@/lib/format";

export default async function PipelinePage() {
  await requirePermission("pipeline.view");
  const { scopeUser, teamIds } = await getScope();
  const [stages, prospects] = await Promise.all([
    prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.prospect.findMany({
      where: { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] },
      select: { id: true, schoolName: true, city: true, priority: true, stageId: true, estimatedPotential: true, assignedTo: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 1000,
    }),
  ]);
  return (
    <>
      <PageHeader title="Sales Pipeline" subtitle="Schools and coaching institutes by stage. Open one to change its status." />
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto sm:snap-none px-4 pb-4 sm:mx-0 sm:px-0">
        {stages.map((s) => {
          const items = prospects.filter((p) => p.stageId === s.id);
          const sum = items.reduce((a, p) => a + (p.estimatedPotential ?? 0), 0);
          return (
            <div key={s.id} className="w-[80vw] max-w-[18rem] shrink-0 snap-start scroll-ml-4 rounded-xl bg-slate-100 p-2 sm:w-64">
              <div className="mb-2 px-1">
                <div className="flex items-center justify-between text-sm font-semibold text-slate-700"><span>{s.name}</span><span className="text-slate-500">{items.length}</span></div>
                {sum > 0 && <div className="text-xs text-slate-500">{formatINR(sum)}</div>}
              </div>
              <ul className="max-h-[65vh] space-y-2 overflow-y-auto">
                {items.map((p) => (
                  <li key={p.id}>
                    <Link href={`/prospects/${p.id}`} className="block rounded-lg border border-slate-200 bg-white p-2.5 text-sm shadow-sm hover:border-brand-300">
                      <div className="font-medium leading-snug">{p.schoolName}</div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">{p.city ?? "—"} · {p.assignedTo?.name ?? "Unassigned"}</span>
                        <PriorityBadge priority={p.priority} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
