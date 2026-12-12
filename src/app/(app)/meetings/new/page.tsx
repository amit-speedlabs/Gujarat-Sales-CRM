import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { getScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { MEETING_MODES, MEETING_TYPES } from "@/lib/constants";
import { scheduleMeeting } from "@/server/meeting-actions";
import { getSchoolOptions } from "@/server/queries";
import { SearchSelect } from "@/components/SearchSelect";

export default async function NewMeetingPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const [schools, team] = await Promise.all([
    getSchoolOptions(scopeUser, teamIds),
    can(user.role, "prospects.assign") ? prisma.user.findMany({ where: { id: { in: teamIds }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader title="Schedule a meeting" />
      <div className="card max-w-3xl p-5">
        <ActionForm action={scheduleMeeting} submitLabel="Schedule meeting" className="grid grid-cols-1 gap-4 sm:grid-cols-2" resetOnSuccess={false}>
          <div className="sm:col-span-2">
            <label className="label">School *</label>
            <SearchSelect name="prospectId" defaultValue={prospect ?? ""} className="input" required>
              <option value="" disabled>Select school…</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </SearchSelect>
          </div>
          <div>
            <label className="label">Meeting type *</label>
            <SearchSelect name="meetingType" className="input">{MEETING_TYPES.map((t) => <option key={t}>{t}</option>)}</SearchSelect>
          </div>
          <div>
            <label className="label">Mode *</label>
            <SearchSelect name="mode" className="input">{MEETING_MODES.map((t) => <option key={t}>{t}</option>)}</SearchSelect>
          </div>
          <div>
            <label className="label">Date & time *</label>
            <input name="scheduledAt" type="datetime-local" className="input" required />
          </div>
          <div>
            <label className="label">Duration (minutes)</label>
            <input name="durationMins" type="number" min={5} step={5} defaultValue={45} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Title</label>
            <input name="title" className="input" placeholder="Defaults to “<type> with <school>”" />
          </div>
          <div>
            <label className="label">Location or meeting link</label>
            <input name="location" className="input" />
          </div>
          <div>
            <label className="label">School attendees</label>
            <input name="attendees" className="input" placeholder="Principal, Trustee…" />
          </div>
          {team.length > 1 && (
            <div>
              <label className="label">Meeting owner</label>
              <SearchSelect name="ownerId" defaultValue={user.id} className="input">{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</SearchSelect>
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="label">Agenda</label>
            <textarea name="agenda" rows={3} className="input" />
          </div>
        </ActionForm>
      </div>
    </>
  );
}
