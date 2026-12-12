import { PageHeader } from "@/components/ui";
import { ActivityForm } from "@/components/ActivityForm";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { KIND_MEETING } from "@/lib/constants";
import { getMasterData, getSchoolOptions } from "@/server/queries";

export default async function NewActivityPage({ searchParams }: { searchParams: Promise<{ prospect?: string; kind?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect, kind } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const [schools, { stages }, team] = await Promise.all([
    getSchoolOptions(scopeUser, teamIds),
    getMasterData(),
    can(user.role, "prospects.assign")
      ? prisma.user.findMany({ where: { id: { in: teamIds }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);
  const meeting = kind === "meeting" || kind === KIND_MEETING;
  return (
    <>
      <PageHeader title={meeting ? "Add a meeting" : "Log a visit or meeting"}
        subtitle="Record a field visit or a meeting that just happened, or schedule one for later." />
      <div className="max-w-3xl">
        <ActivityForm
          schools={schools}
          stages={stages.map((s) => ({ id: s.id, label: s.name }))}
          team={team.map((u) => ({ id: u.id, label: u.name }))}
          currentUserId={user.id}
          defaultProspectId={prospect}
          defaultKind={meeting ? KIND_MEETING : undefined}
        />
      </div>
    </>
  );
}
