import { ProspectForm } from "@/components/ProspectForm";
import { PageHeader } from "@/components/ui";
import { getScope, requirePermission } from "@/lib/auth";
import { can } from "@/lib/roles";
import { getAssignableUsers, getManagerOptions, getMasterData } from "@/server/queries";

export default async function NewProspectPage() {
  await requirePermission("prospects.create");
  const { user, scopeUser, teamIds } = await getScope();
  const [master, users, managers] = await Promise.all([getMasterData(), getAssignableUsers(scopeUser, teamIds), getManagerOptions()]);
  return (
    <>
      <PageHeader title="Add New Prospect" subtitle="We check for existing records as you type." />
      <ProspectForm
        sources={master.sources} channels={master.channels} programmes={master.programmes}
        users={users} managers={managers} canAssign={can(user.role, "prospects.assign")} currentUserId={user.id}
      />
    </>
  );
}
