import { PageHeader } from "@/components/ui";
import { WorkshopForm } from "@/components/WorkshopForm";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { getMasterData, getSchoolOptions } from "@/server/queries";

export default async function NewWorkshopPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const [schools, { stages }, team] = await Promise.all([
    getSchoolOptions(scopeUser, teamIds),
    getMasterData(),
    can(user.role, "prospects.assign")
      ? prisma.user.findMany({ where: { id: { in: teamIds }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Robotics & AI workshop" subtitle="Schedule a workshop at a school, or record one that has been conducted." />
      <div className="max-w-3xl">
        <WorkshopForm
          schools={schools}
          stages={stages.map((s) => ({ id: s.id, label: s.name }))}
          team={team.map((u) => ({ id: u.id, label: u.name }))}
          currentUserId={user.id}
          defaultProspectId={prospect}
        />
      </div>
    </>
  );
}
