import { PageHeader, Section } from "@/components/ui";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { prospectScopeWhere } from "@/lib/scope";
import { formatINR } from "@/lib/format";

type Row = { label: string; total: number; won: number; potential: number };

function Table({ rows, first }: { rows: Row[]; first: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead><tr><th className="th">{first}</th><th className="th text-right">Prospects</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th><th className="th text-right">Potential</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && <tr><td className="td text-slate-400" colSpan={5}>No data</td></tr>}
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="td">{r.label}</td>
              <td className="td text-right tabular-nums">{r.total}</td>
              <td className="td text-right tabular-nums">{r.won}</td>
              <td className="td text-right tabular-nums">{r.total ? `${Math.round((r.won / r.total) * 100)}%` : "—"}</td>
              <td className="td text-right tabular-nums">{formatINR(r.potential)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ReportsPage() {
  await requirePermission("reports.view");
  const { scopeUser, teamIds } = await getScope();
  const prospects = await prisma.prospect.findMany({
    where: { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] },
    select: {
      state: true, city: true, estimatedPotential: true, stage: { select: { name: true, isWon: true } },
      assignedTo: { select: { name: true } }, leadSource: { select: { name: true } }, channel: { select: { name: true } },
      programmes: { select: { programme: { select: { name: true } } } },
    },
  });
  const group = (key: (p: (typeof prospects)[number]) => string[]): Row[] => {
    const m = new Map<string, Row>();
    for (const p of prospects)
      for (const label of key(p)) {
        const r = m.get(label) ?? { label, total: 0, won: 0, potential: 0 };
        r.total++;
        if (p.stage.isWon) r.won++;
        r.potential += p.estimatedPotential ?? 0;
        m.set(label, r);
      }
    return [...m.values()].sort((a, b) => b.total - a.total);
  };
  return (
    <>
      <PageHeader title="Reports & Analytics" subtitle={`${prospects.length} schools in your scope`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="By salesperson"><Table first="Salesperson" rows={group((p) => [p.assignedTo?.name ?? "Unassigned"])} /></Section>
        <Section title="By stage"><Table first="Stage" rows={group((p) => [p.stage.name])} /></Section>
        <Section title="By state"><Table first="State" rows={group((p) => [p.state ?? "Not set"])} /></Section>
        <Section title="By city"><Table first="City" rows={group((p) => [p.city ?? "Not set"])} /></Section>
        <Section title="By lead source"><Table first="Lead source" rows={group((p) => [p.leadSource?.name ?? "Not set"])} /></Section>
        <Section title="By channel"><Table first="Channel" rows={group((p) => [p.channel?.name ?? "Not set"])} /></Section>
        <Section title="By programme interest"><Table first="Programme" rows={group((p) => p.programmes.map((x) => x.programme.name))} /></Section>
      </div>
    </>
  );
}
