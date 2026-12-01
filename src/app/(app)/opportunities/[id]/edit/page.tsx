import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { OpportunityForm } from "@/components/OpportunityForm";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { canEditProspect } from "@/lib/scope";
import { academicYear } from "@/lib/opportunity";
import { getMasterData } from "@/server/queries";
import { getApprovalThreshold } from "@/server/settings";

export default async function EditOpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, scopeUser, teamIds } = await getScope();
  const o = await prisma.opportunity.findUnique({ where: { id }, include: { prospect: true, lines: true } });
  if (!o || o.stage === "Won" || o.stage === "Lost") notFound();
  if (!((teamIds.includes(o.ownerId) || can(user.role, "prospects.viewAll")) && canEditProspect(scopeUser, teamIds, o.prospect))) notFound();
  const [{ programmes }, threshold] = await Promise.all([getMasterData(), getApprovalThreshold()]);
  return (
    <>
      <PageHeader title={`Edit ${o.name}`} subtitle={`${o.oppId} · ${o.prospect.schoolName}`} />
      <div className="max-w-4xl">
        <OpportunityForm
          initial={{
            id: o.id, name: o.name, academicYear: o.academicYear, notes: o.notes,
            expectedCloseDate: o.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
            lines: o.lines.map((l) => ({ programmeId: l.programmeId, students: l.students, pricePerUnit: l.pricePerUnit, amount: l.amount })),
          }}
          schools={[]} owners={[]} programmes={programmes.map((p) => ({ id: p.id, label: p.name }))}
          defaultYear={academicYear()} threshold={threshold} currentUserId={user.id}
        />
      </div>
    </>
  );
}
