import { notFound } from "next/navigation";
import { ProspectForm } from "@/components/ProspectForm";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/roles";
import { getAssignableUsers, getManagerOptions, getMasterData, getProspectForView } from "@/server/queries";

export default async function EditProspectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { prospect, user, scopeUser, teamIds, canEdit } = await getProspectForView(id);
  if (!canEdit || !prospect.isActive) notFound();
  const [master, users, managers] = await Promise.all([getMasterData(), getAssignableUsers(scopeUser, teamIds), getManagerOptions()]);
  // Keep the current owner selectable even if outside the editor's assignable list.
  if (prospect.assignedTo && !users.some((u) => u.id === prospect.assignedTo!.id))
    users.unshift({ id: prospect.assignedTo.id, name: prospect.assignedTo.name, role: "", managerId: prospect.reportingManagerId });
  return (
    <>
      <PageHeader title={`Edit ${prospect.schoolName}`} subtitle={prospect.crmId} />
      <ProspectForm
        initial={{
          ...prospect,
          programmeIds: prospect.programmes.map((p) => p.programmeId),
          contacts: prospect.contacts.map((c) => ({ name: c.name, designation: c.designation ?? "", department: c.department ?? "", phone: c.phone ?? "", email: c.email ?? "", isDecisionMaker: c.isDecisionMaker })),
        }}
        sources={master.sources} channels={master.channels} programmes={master.programmes}
        users={users} managers={managers} canAssign={can(user.role, "prospects.assign")} currentUserId={user.id}
      />
    </>
  );
}
