import { PageHeader } from "@/components/ui";
import { OpportunityForm } from "@/components/OpportunityForm";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { academicYear } from "@/lib/opportunity";
import { getMasterData, getSchoolOptions } from "@/server/queries";
import { getApprovalThreshold } from "@/server/settings";

export default async function NewOpportunityPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const [schools, { programmes }, threshold, owners] = await Promise.all([
    getSchoolOptions(scopeUser, teamIds), getMasterData(), getApprovalThreshold(),
    can(user.role, "prospects.assign") ? prisma.user.findMany({ where: { id: { in: teamIds }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="New opportunity" subtitle="Record the programmes the school or institute is buying and their value." />
      <div className="max-w-4xl">
        <OpportunityForm schools={schools} programmes={programmes.map((p) => ({ id: p.id, label: p.name }))} owners={owners.map((o) => ({ id: o.id, label: o.name }))}
          defaultProspectId={prospect} defaultYear={academicYear()} threshold={threshold} currentUserId={user.id} />
      </div>
    </>
  );
}
