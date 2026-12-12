import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentGallery } from "@/components/Attachments";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { canEditProspect, canViewProspect } from "@/lib/scope";
import { FOLLOWUP_TYPES, MEETING_OUTCOMES } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { addMeetingPhotos, cancelMeeting, completeMeeting, rescheduleMeeting, reviewMeeting } from "@/server/meeting-actions";
import { SearchSelect } from "@/components/SearchSelect";
import { PhotoPicker } from "@/components/PhotoPicker";

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, scopeUser, teamIds } = await getScope();
  const m = await prisma.meeting.findUnique({
    where: { id },
    include: {
      prospect: true, owner: { select: { id: true, name: true } }, reviewedBy: { select: { name: true } },
      attachments: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!m || !(teamIds.includes(m.ownerId) || canViewProspect(scopeUser, teamIds, m.prospect))) notFound();
  const editable = teamIds.includes(m.ownerId) && canEditProspect(scopeUser, teamIds, m.prospect);
  const canReview = can(user.role, "meetings.review") && m.status === "Completed" && m.ownerId !== user.id &&
    (can(user.role, "prospects.viewAll") || teamIds.includes(m.ownerId));

  return (
    <>
      <PageHeader title={m.title} subtitle={`${m.meetingType} · ${m.mode} · ${formatDateTime(m.scheduledAt)} · ${m.owner.name}`}
        actions={<Link href={`/prospects/${m.prospectId}`} className="btn-secondary">Open school</Link>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Details">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="School" value={m.prospect.schoolName} />
              <Field label="Status" value={m.status} />
              <Field label="Duration" value={m.durationMins && `${m.durationMins} min`} />
              <Field label="Location / link" value={m.location} />
              <Field label="Attendees" value={m.attendees} />
              <div className="sm:col-span-2"><Field label="Agenda" value={m.agenda && <span className="whitespace-pre-line">{m.agenda}</span>} /></div>
            </dl>
          </Section>
          {m.status !== "Scheduled" && (
            <Section title="Outcome">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Outcome" value={m.outcome} />
                <Field label="Completed" value={formatDateTime(m.completedAt)} />
                <div className="sm:col-span-2"><Field label="Minutes" value={m.minutes && <span className="whitespace-pre-line">{m.minutes}</span>} /></div>
                <div className="sm:col-span-2"><Field label="Next steps" value={m.nextSteps && <span className="whitespace-pre-line">{m.nextSteps}</span>} /></div>
              </dl>
            </Section>
          )}
          {(m.attachments.length > 0 || (editable && m.status === "Completed")) && (
            <Section title={`Photos & files (${m.attachments.length})`}>
              <AttachmentGallery files={m.attachments} />
              {editable && m.status === "Completed" && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <ActionForm action={addMeetingPhotos} submitLabel="Save photos" submitClassName="btn-secondary" pendingLabel="Uploading…">
                    <input type="hidden" name="id" value={m.id} />
                    <PhotoPicker name="files" label="Add more photos" />
                  </ActionForm>
                </div>
              )}
            </Section>
          )}
          {m.reviewComment && (
            <Section title="Manager review">
              <p className="whitespace-pre-line text-sm">{m.reviewComment}</p>
              <p className="mt-1 text-xs text-slate-500">{m.reviewedBy?.name} · {formatDateTime(m.reviewedAt)}</p>
            </Section>
          )}
          {editable && m.status === "Scheduled" && (
            <Section title="Record the outcome">
              <ActionForm action={completeMeeting} submitLabel="Mark completed" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={m.id} />
                <div className="sm:col-span-2">
                  <label className="label">Outcome *</label>
                  <SearchSelect name="outcome" className="input" defaultValue="" required>
                    <option value="" disabled>Select…</option>
                    {MEETING_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
                  </SearchSelect>
                </div>
                <div className="sm:col-span-2"><label className="label">Attendees</label><input name="attendees" defaultValue={m.attendees ?? ""} className="input" /></div>
                <div className="sm:col-span-2"><label className="label">Minutes / discussion notes *</label><textarea name="minutes" rows={4} className="input" required /></div>
                <div className="sm:col-span-2"><label className="label">Next steps</label><textarea name="nextSteps" rows={2} className="input" /></div>
                <div><label className="label">Next follow-up</label><input name="nextFollowUpAt" type="datetime-local" className="input" /></div>
                <div><label className="label">Follow-up type</label><SearchSelect name="nextFollowUpType" className="input">{FOLLOWUP_TYPES.map((t) => <option key={t}>{t}</option>)}</SearchSelect></div>
                <div className="sm:col-span-2"><PhotoPicker name="files" label="Photos from the meeting" /></div>
                <div className="sm:col-span-2"><label className="label">Documents (optional)</label><input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" /></div>
              </ActionForm>
            </Section>
          )}
        </div>
        <div className="space-y-6">
          {canReview && !m.reviewedById && (
            <Section title="Review this meeting">
              <ActionForm action={reviewMeeting} submitLabel="Save review">
                <input type="hidden" name="id" value={m.id} />
                <textarea name="reviewComment" rows={3} className="input" placeholder="Feedback for the salesperson" required />
              </ActionForm>
            </Section>
          )}
          {editable && m.status === "Scheduled" && (
            <>
              <Section title="Reschedule">
                <ActionForm action={rescheduleMeeting} submitLabel="Reschedule" submitClassName="btn-secondary">
                  <input type="hidden" name="id" value={m.id} />
                  <input name="scheduledAt" type="datetime-local" className="input" required />
                  <input name="reason" className="input" placeholder="Reason (optional)" />
                </ActionForm>
              </Section>
              <Section title="Cancel meeting">
                <ActionForm action={cancelMeeting} submitLabel="Cancel meeting" submitClassName="btn-danger" confirm="Cancel this meeting?">
                  <input type="hidden" name="id" value={m.id} />
                  <input name="reason" className="input" placeholder="Reason" required />
                </ActionForm>
              </Section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
