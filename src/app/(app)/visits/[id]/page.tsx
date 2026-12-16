import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentGallery } from "@/components/Attachments";
import { CheckOutButton } from "@/components/CheckOutButton";
import { GpsCheckIn } from "@/components/GpsCheckIn";
import { SearchSelect } from "@/components/SearchSelect";
import { PhotoPicker } from "@/components/PhotoPicker";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { canEditProspect, canViewProspect } from "@/lib/scope";
import { ACTIVITY_OUTCOMES, FOLLOWUP_TYPES, KIND_VISIT, KIND_WORKSHOP } from "@/lib/constants";
import { formatStages } from "@/lib/nep-stages";
import { formatINR } from "@/lib/format";
import { PAID } from "@/lib/workshop";
import { WorkshopFormatFields, WorkshopResultFields } from "@/components/WorkshopForm";
import { activityLabel, isInPerson } from "@/lib/activity";
import { formatDateTime, mapsLink } from "@/lib/format";
import { getMasterData } from "@/server/queries";
import { addActivityPhotos, cancelActivity, completeActivity, rescheduleActivity, reviewActivity } from "@/server/activity-actions";

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; logged?: string }> }) {
  const { id } = await params;
  const { saved, logged } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const a = await prisma.meeting.findUnique({
    where: { id },
    include: {
      prospect: true, owner: { select: { id: true, name: true } }, reviewedBy: { select: { name: true } },
      attachments: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!a || !(teamIds.includes(a.ownerId) || canViewProspect(scopeUser, teamIds, a.prospect))) notFound();
  const editable = teamIds.includes(a.ownerId) && canEditProspect(scopeUser, teamIds, a.prospect);
  const canReview = can(user.role, "meetings.review") && a.status === "Completed" && a.ownerId !== user.id &&
    (can(user.role, "prospects.viewAll") || teamIds.includes(a.ownerId));
  const isVisit = a.kind === KIND_VISIT;
  const isWorkshop = a.kind === KIND_WORKSHOP;
  const noun = isWorkshop ? "workshop" : isVisit ? "visit" : "meeting";
  const Noun = noun[0].toUpperCase() + noun.slice(1);
  const inPerson = isInPerson(a.mode);
  const [follow, { stages }] = await Promise.all([
    a.followUpId ? prisma.followUp.findUnique({ where: { id: a.followUpId } }) : Promise.resolve(null),
    editable && a.status === "Scheduled" ? getMasterData() : Promise.resolve({ stages: [] as { id: string; name: string }[] }),
  ]);
  const inMap = mapsLink(a.checkInLat, a.checkInLng);
  const outMap = mapsLink(a.checkOutLat, a.checkOutLng);
  const minutesAtSchool = a.checkInAt && a.checkOutAt ? Math.round((+a.checkOutAt - +a.checkInAt) / 60000) : null;
  const flash = saved === "scheduled" ? `${Noun} scheduled.` : saved || logged ? `${Noun} saved.${follow ? " Follow-up scheduled." : ""}` : null;

  return (
    <>
      {flash && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{flash}</div>}
      <PageHeader title={a.prospect.schoolName}
        subtitle={isWorkshop
          ? `${a.title}${a.mode !== "In-person" ? ` · ${a.mode}` : ""} · ${formatDateTime(a.scheduledAt)} · ${a.owner.name}`
          : `${activityLabel(a)} · ${a.title !== a.meetingType ? `${a.title} · ` : ""}${a.meetingType} · ${formatDateTime(a.scheduledAt)} · ${a.owner.name}`}
        actions={<>
          {a.ownerId === user.id && a.checkInAt && !a.checkOutAt && <CheckOutButton activityId={a.id} />}
          <Link href={`/prospects/${a.prospectId}`} className="btn-secondary">Open record</Link>
        </>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {isWorkshop && (
            <Section title="Workshop">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Topic" value={a.workshopTopic} />
                <Field label="Free or paid" value={a.workshopFormat === PAID ? `Paid · ${formatINR(a.workshopFee)}` : a.workshopFormat} />
                <Field label="Grades covered" value={formatStages(a.workshopGrades)} />
                <Field label="Trainer" value={a.workshopTrainer} />
                <Field label={a.status === "Completed" ? "Students attended" : "Expected students"} value={a.workshopStudents} />
                <Field label="Teachers attended" value={a.workshopTeachers} />
                {a.status === "Completed" && <Field label="School's feedback" value={a.workshopFeedback} />}
              </dl>
            </Section>
          )}
          <Section title="Details">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Type" value={activityLabel(a)} />
              <Field label="Status" value={a.status} />
              {!isWorkshop && <Field label="Purpose" value={a.meetingType} />}
              <Field label="Duration" value={a.durationMins && `${a.durationMins} min`} />
              <Field label={inPerson ? "Location" : "Link / number"} value={a.location} />
              <Field label={isWorkshop ? "School contact" : a.status === "Scheduled" ? "Who you will meet" : "Person met / attendees"} value={a.attendees} />
              <div className="sm:col-span-2"><Field label="Agenda / purpose notes" value={a.agenda && <span className="whitespace-pre-line">{a.agenda}</span>} /></div>
            </dl>
          </Section>
          {a.status !== "Scheduled" && (
            <Section title="Outcome">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Outcome" value={a.outcome} />
                <Field label="Recorded" value={formatDateTime(a.completedAt)} />
                <Field label="Next follow-up" value={follow && `${follow.type} · ${formatDateTime(follow.dueAt)} (${follow.status})`} />
                <div className="sm:col-span-2"><Field label={isWorkshop ? "How it went" : "Discussion notes"} value={a.minutes && <span className="whitespace-pre-line">{a.minutes}</span>} /></div>
                <div className="sm:col-span-2"><Field label="Next steps" value={a.nextSteps && <span className="whitespace-pre-line">{a.nextSteps}</span>} /></div>
              </dl>
            </Section>
          )}
          {(a.attachments.length > 0 || (editable && a.status === "Completed")) && (
            <Section title={`Photos & files (${a.attachments.length})`}>
              <AttachmentGallery files={a.attachments} />
              {editable && a.status === "Completed" && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <ActionForm action={addActivityPhotos} submitLabel="Save photos" submitClassName="btn-secondary" pendingLabel="Uploading…">
                    <input type="hidden" name="id" value={a.id} />
                    <PhotoPicker name="files" label="Add more photos" />
                  </ActionForm>
                </div>
              )}
            </Section>
          )}
          {a.reviewComment && (
            <Section title="Manager review">
              <p className="whitespace-pre-line text-sm">{a.reviewComment}</p>
              <p className="mt-1 text-xs text-slate-500">{a.reviewedBy?.name} · {formatDateTime(a.reviewedAt)}</p>
            </Section>
          )}
          {editable && a.status === "Scheduled" && (
            <Section title="Record the outcome">
              <ActionForm action={completeActivity} submitLabel="Mark done" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={a.id} />
                {inPerson && <div className="sm:col-span-2"><GpsCheckIn hint="On site? Check in to record your location." /></div>}
                {isWorkshop ? (
                  <>
                    <WorkshopResultFields defaultStudents={a.workshopStudents} defaultTeachers={a.workshopTeachers} />
                    <WorkshopFormatFields defaultFormat={a.workshopFormat ?? "Free demo"} defaultFee={a.workshopFee} />
                    <div className="sm:col-span-2"><label className="label">Trainer</label><input name="workshopTrainer" defaultValue={a.workshopTrainer ?? ""} className="input" /></div>
                  </>
                ) : (
                <div className="sm:col-span-2">
                  <label className="label">Outcome *</label>
                  <SearchSelect name="outcome" className="input" defaultValue="" required>
                    <option value="" disabled>Select…</option>
                    {ACTIVITY_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
                  </SearchSelect>
                </div>
                )}
                <div className="sm:col-span-2"><label className="label">{isWorkshop ? "School contact" : "Person met / attendees"}</label><input name="attendees" defaultValue={a.attendees ?? ""} className="input" /></div>
                <div className="sm:col-span-2"><label className="label">{isWorkshop ? "How it went" : "Discussion notes"}{!isVisit && !isWorkshop && " *"}</label><textarea name="minutes" rows={4} className="input" required={!isVisit && !isWorkshop} /></div>
                <div className="sm:col-span-2"><label className="label">Next steps</label><textarea name="nextSteps" rows={2} className="input" /></div>
                <div><label className="label">Next follow-up</label><input name="nextFollowUpAt" type="datetime-local" className="input" /></div>
                <div><label className="label">Follow-up type</label><SearchSelect name="nextFollowUpType" className="input">{FOLLOWUP_TYPES.map((t) => <option key={t}>{t}</option>)}</SearchSelect></div>
                <div className="sm:col-span-2"><PhotoPicker name="files" label={`Photos from the ${noun}`} /></div>
                <div className="sm:col-span-2"><label className="label">Documents (optional)</label><input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" /></div>
                <div>
                  <label className="label">Change sales status (optional)</label>
                  <SearchSelect name="stageId" className="input" defaultValue="">
                    <option value="">Keep automatic</option>
                    {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </SearchSelect>
                </div>
                <div><label className="label">Reason for the change</label><input name="stageRemarks" className="input" /></div>
              </ActionForm>
            </Section>
          )}
        </div>
        <div className="space-y-6">
          {(inPerson && (a.checkInAt || a.status === "Completed")) && (
            <Section title="Location">
              <dl className="space-y-3">
                <Field label="Check-in" value={a.checkInAt ? <>{formatDateTime(a.checkInAt)}{inMap && <> · <a className="text-brand-600 hover:underline" href={inMap} target="_blank" rel="noreferrer">map</a></>}{a.checkInAcc != null && <span className="text-xs text-slate-500"> (±{Math.round(a.checkInAcc)} m)</span>}</> : <span className="text-amber-700">No GPS check-in</span>} />
                <Field label="Check-out" value={a.checkOutAt && <>{formatDateTime(a.checkOutAt)}{outMap && <> · <a className="text-brand-600 hover:underline" href={outMap} target="_blank" rel="noreferrer">map</a></>}</>} />
                <Field label="Time on site" value={minutesAtSchool != null && `${minutesAtSchool} min`} />
                <Field label="Address" value={[a.prospect.address, a.prospect.area, a.prospect.city].filter(Boolean).join(", ")} />
              </dl>
            </Section>
          )}
          {canReview && !a.reviewedById && (
            <Section title={`Review this ${noun}`}>
              <ActionForm action={reviewActivity} submitLabel="Save review">
                <input type="hidden" name="id" value={a.id} />
                <textarea name="reviewComment" rows={3} className="input" placeholder="Feedback for the salesperson" required />
              </ActionForm>
            </Section>
          )}
          {editable && a.status === "Scheduled" && (
            <>
              <Section title="Reschedule">
                <ActionForm action={rescheduleActivity} submitLabel="Reschedule" submitClassName="btn-secondary">
                  <input type="hidden" name="id" value={a.id} />
                  <input name="scheduledAt" type="datetime-local" className="input" required />
                  <input name="reason" className="input" placeholder="Reason (optional)" />
                </ActionForm>
              </Section>
              <Section title={`Cancel ${noun}`}>
                <ActionForm action={cancelActivity} submitLabel={`Cancel ${noun}`} submitClassName="btn-danger" confirm={`Cancel this ${noun}?`}>
                  <input type="hidden" name="id" value={a.id} />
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
