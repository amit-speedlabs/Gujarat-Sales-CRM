import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { FOLLOWUP_TYPES, TASK_PRIORITIES } from "@/lib/constants";
import { addFollowUp } from "@/server/prospect-actions";
import { getSchoolOptions } from "@/server/queries";
import { SearchSelect } from "@/components/SearchSelect";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const [schools, team] = await Promise.all([
    getSchoolOptions(scopeUser, teamIds),
    can(user.role, "prospects.assign") ? prisma.user.findMany({ where: { id: { in: teamIds }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="New follow-up or task" />
      <div className="card max-w-2xl p-5">
        <ActionForm action={addFollowUp} submitLabel="Create task" successMessage="Task created. Add another or go back to the list." className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">School / institute *</label>
            <SearchSelect name="prospectId" defaultValue={prospect ?? ""} className="input" required>
              <option value="" disabled>Select school or institute…</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </SearchSelect>
          </div>
          <div className="sm:col-span-2"><label className="label">What needs to happen? *</label><input name="title" className="input" required /></div>
          <div><label className="label">Type</label><SearchSelect name="type" className="input">{FOLLOWUP_TYPES.map((t) => <option key={t}>{t}</option>)}</SearchSelect></div>
          <div><label className="label">Priority</label><SearchSelect name="priority" defaultValue="Normal" className="input">{TASK_PRIORITIES.map((t) => <option key={t}>{t}</option>)}</SearchSelect></div>
          <div><label className="label">Due *</label><input name="dueAt" type="datetime-local" className="input" required /></div>
          {team.length > 1 ? (
            <div><label className="label">Assign to</label><SearchSelect name="assignedToId" defaultValue={user.id} className="input">{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</SearchSelect></div>
          ) : <input type="hidden" name="assignedToId" value={user.id} />}
          <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" rows={3} className="input" /></div>
        </ActionForm>
      </div>
    </>
  );
}
