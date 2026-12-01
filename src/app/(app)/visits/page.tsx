import Link from "next/link";
import { PageHeader, PendingSpec, Section, Empty } from "@/components/ui";
import { VisitForm } from "@/components/ProspectActions";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { prospectScopeWhere } from "@/lib/scope";
import { formatDate } from "@/lib/format";

export default async function VisitsPage() {
  const { user, scopeUser, teamIds } = await getScope();
  const canLog = can(user.role, "prospects.edit");
  const [visits, schools] = await Promise.all([
    prisma.visit.findMany({
      where: can(user.role, "prospects.viewAll") ? {} : { userId: { in: teamIds } },
      orderBy: { visitDate: "desc" }, take: 100,
      include: { prospect: { select: { id: true, schoolName: true, city: true } }, user: { select: { name: true } } },
    }),
    canLog
      ? prisma.prospect.findMany({ where: { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] }, select: { id: true, schoolName: true, city: true }, orderBy: { schoolName: "asc" } })
      : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Daily Visits" subtitle="School visits by you and your team" />
      <PendingSpec module="Daily Visits">Basic visit logging works today (date, school, purpose, outcome, notes). Check-in, photos, GPS and the full visit form will follow PRD section 5.</PendingSpec>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {canLog && (
          <Section title="Log a visit">
            <VisitForm prospects={schools.map((s) => ({ id: s.id, label: `${s.schoolName}${s.city ? ` (${s.city})` : ""}` }))} />
          </Section>
        )}
        <div className={canLog ? "lg:col-span-2" : "lg:col-span-3"}>
          <Section title="Recent visits">
            {visits.length === 0 ? <Empty>No visits recorded yet.</Empty> : (
              <ul className="divide-y divide-slate-100">
                {visits.map((v) => (
                  <li key={v.id} className="py-2.5 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <Link href={`/prospects/${v.prospect.id}`} className="font-medium hover:text-brand-600">{v.prospect.schoolName}</Link>
                      <span className="text-xs text-slate-500">{formatDate(v.visitDate)} · {v.user.name}</span>
                    </div>
                    <div className="text-xs text-slate-600">{[v.purpose, v.outcome].filter(Boolean).join(" · ")}</div>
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
