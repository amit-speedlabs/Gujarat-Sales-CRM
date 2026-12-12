import Link from "next/link";
import { PageHeader, Section, Empty, StatCard } from "@/components/ui";
import { RangeFilter } from "@/components/RangeFilter";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere } from "@/lib/scope";
import { formatDate, formatTime, mapsLink, resolveRange } from "@/lib/format";
import { getVisibleOwners } from "@/server/queries";

type P = { from?: string; to?: string; owner?: string; q?: string };

export default async function VisitsPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const isManager = can(user.role, "team.view") || can(user.role, "prospects.viewAll");
  const range = resolveRange(params, isManager ? "today" : "week");
  const q = params.q?.trim();
  const where = {
    AND: [
      activityScopeWhere(scopeUser, teamIds, "userId"),
      { visitDate: { gte: range.start, lte: range.end } },
      params.owner ? { userId: params.owner } : {},
      q ? { OR: [
        { prospect: { schoolName: { contains: q, mode: "insensitive" as const } } },
        { prospect: { crmId: { contains: q, mode: "insensitive" as const } } },
        { prospect: { city: { contains: q, mode: "insensitive" as const } } },
        { user: { name: { contains: q, mode: "insensitive" as const } } },
        { visitType: { contains: q, mode: "insensitive" as const } },
        { outcome: { contains: q, mode: "insensitive" as const } },
        { personMet: { contains: q, mode: "insensitive" as const } },
      ] } : {},
    ],
  };
  const [visits, owners] = await Promise.all([
    prisma.visit.findMany({
      where, orderBy: { visitDate: "desc" }, take: 500,
      include: {
        prospect: { select: { id: true, schoolName: true, city: true } },
        user: { select: { id: true, name: true } },
        _count: { select: { attachments: true } },
      },
    }),
    isManager ? getVisibleOwners(scopeUser, teamIds) : Promise.resolve([]),
  ]);

  const schools = new Set(visits.map((v) => v.prospect.id)).size;
  const gps = visits.filter((v) => v.checkInLat != null).length;
  const byPerson = new Map<string, { name: string; visits: number; schools: Set<string>; gps: number; photos: number }>();
  for (const v of visits) {
    const r = byPerson.get(v.user.id) ?? { name: v.user.name, visits: 0, schools: new Set(), gps: 0, photos: 0 };
    r.visits++; r.schools.add(v.prospect.id); if (v.checkInLat != null) r.gps++; r.photos += v._count.attachments;
    byPerson.set(v.user.id, r);
  }

  return (
    <>
      <PageHeader title="Daily Visits" subtitle={isManager ? "School visits by your team" : "Your school visits"}
        actions={can(user.role, "prospects.edit") && <Link href="/visits/new" className="btn-primary"><Icon name="plus" /> Log visit</Link>} />
      <RangeFilter basePath="/visits" from={range.from} to={range.to} owner={params.owner} owners={isManager ? owners : undefined}
        q={q} searchPlaceholder={isManager ? "School, CRM ID, city, salesperson, outcome…" : "School, CRM ID, city, outcome…"} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Visits" value={visits.length} />
        <StatCard label="Schools covered" value={schools} />
        <StatCard label="GPS verified" value={visits.length ? `${Math.round((gps / visits.length) * 100)}%` : "—"} hint={`${gps} of ${visits.length}`} />
        <StatCard label="Photos" value={visits.reduce((a, v) => a + v._count.attachments, 0)} />
      </div>

      {isManager && byPerson.size > 0 && (
        <div className="mb-6">
          <Section title="By salesperson">
            <div className="scroll-x overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr><th className="th">Salesperson</th><th className="th text-right">Visits</th><th className="th text-right">Schools</th><th className="th text-right">GPS check-ins</th><th className="th text-right">Photos</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {[...byPerson.entries()].sort((a, b) => b[1].visits - a[1].visits).map(([id, r]) => (
                    <tr key={id}>
                      <td className="td"><Link className="hover:text-brand-600" href={`/visits?from=${range.from}&to=${range.to}&owner=${id}`}>{r.name}</Link></td>
                      <td className="td text-right tabular-nums">{r.visits}</td>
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

      <Section title="Visits">
        {visits.length === 0 ? <Empty>{q ? `No visits match “${q}” between these dates. Try widening the From date.` : "No visits in this period."}</Empty> : (
          <ul className="divide-y divide-slate-100">
            {visits.map((v) => {
              const map = mapsLink(v.checkInLat, v.checkInLng);
              return (
                <li key={v.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link href={`/visits/${v.id}`} className="font-medium hover:text-brand-600">{v.prospect.schoolName}</Link>
                      <span className="text-xs text-slate-500"> · {v.prospect.city}</span>
                      <div className="text-xs text-slate-600">{v.visitType} · {v.outcome ?? "No outcome"}{v.personMet ? ` · met ${v.personMet}` : ""}</div>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                      {formatDate(v.visitDate)} {formatTime(v.checkInAt ?? v.visitDate)}{isManager && ` · ${v.user.name}`}
                      <div className="mt-0.5 flex justify-end gap-2">
                        {map ? <a href={map} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">GPS ✓</a> : <span className="text-amber-700">No GPS</span>}
                        {v._count.attachments > 0 && <span>{v._count.attachments} photo{v._count.attachments > 1 ? "s" : ""}</span>}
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
