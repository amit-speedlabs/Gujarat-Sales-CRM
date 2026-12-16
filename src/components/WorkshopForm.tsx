"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { createWorkshop } from "@/server/activity-actions";
import { FOLLOWUP_TYPES, WORKSHOP_FEEDBACK, WORKSHOP_FORMATS, WORKSHOP_OUTCOMES, WORKSHOP_TOPICS } from "@/lib/constants";
import { NEP_STAGES } from "@/lib/nep-stages";
import { PAID } from "@/lib/workshop";
import { compressFormImages } from "@/lib/client-image";
import { SearchSelect } from "@/components/SearchSelect";
import { PhotoPicker } from "@/components/PhotoPicker";
import { GpsCheckIn } from "@/components/GpsCheckIn";
import { Segmented, toLocalInput } from "@/components/ActivityForm";

type Opt = { id: string; label: string };

/** Paid / free choice with the fee box shown for paid workshops. Used on the new form and the outcome form. */
export function WorkshopFormatFields({ defaultFormat = "Free demo", defaultFee }: { defaultFormat?: string; defaultFee?: number | null }) {
  const [format, setFormat] = useState(defaultFormat);
  return (
    <>
      <div>
        <label className="label">Free or paid <span className="text-rose-500">*</span></label>
        <Segmented name="workshopFormat" value={format} onChange={setFormat} options={WORKSHOP_FORMATS.map((f) => [f, f] as [string, string])} />
      </div>
      {format === PAID ? (
        <div>
          <label className="label" htmlFor="workshopFee">Fee charged to the school (₹) <span className="text-rose-500">*</span></label>
          <input id="workshopFee" name="workshopFee" type="number" min={1} step={1} inputMode="numeric" defaultValue={defaultFee ?? ""} className="input" placeholder="Total fee, e.g. 25000" />
        </div>
      ) : <div className="hidden sm:block" />}
    </>
  );
}

/** Students / teachers / feedback / outcome: what happened at the workshop. */
export function WorkshopResultFields({ defaultStudents, defaultTeachers }: { defaultStudents?: number | null; defaultTeachers?: number | null }) {
  return (
    <>
      <div>
        <label className="label" htmlFor="workshopStudents">Students attended <span className="text-rose-500">*</span></label>
        <input id="workshopStudents" name="workshopStudents" type="number" min={1} step={1} inputMode="numeric" defaultValue={defaultStudents ?? ""} className="input" required />
      </div>
      <div>
        <label className="label" htmlFor="workshopTeachers">Teachers attended</label>
        <input id="workshopTeachers" name="workshopTeachers" type="number" min={0} step={1} inputMode="numeric" defaultValue={defaultTeachers ?? ""} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="workshopFeedback">School&apos;s feedback</label>
        <SearchSelect id="workshopFeedback" name="workshopFeedback" className="input" defaultValue="">
          <option value="">Not recorded</option>
          {WORKSHOP_FEEDBACK.map((t) => <option key={t}>{t}</option>)}
        </SearchSelect>
      </div>
      <div>
        <label className="label" htmlFor="outcome">Outcome <span className="text-rose-500">*</span></label>
        <SearchSelect id="outcome" name="outcome" className="input" defaultValue="" required>
          <option value="" disabled>Select outcome…</option>
          {WORKSHOP_OUTCOMES.map((t) => <option key={t}>{t}</option>)}
        </SearchSelect>
      </div>
    </>
  );
}

export function WorkshopForm({
  schools, stages, team, currentUserId, defaultProspectId,
}: {
  schools: Opt[]; stages: Opt[]; team: Opt[]; currentUserId: string; defaultProspectId?: string;
}) {
  const [state, action, pending] = useActionState(createWorkshop, undefined);
  const [, startTransition] = useTransition();
  const [when, setWhen] = useState<"now" | "later">("later");
  const [mode, setMode] = useState("In-person");
  const [changeStage, setChangeStage] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const later = when === "later";
  const inPerson = mode === "In-person";

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setPreparing(true);
        const fd = await compressFormImages(new FormData(form));
        setPreparing(false);
        startTransition(() => action(fd));
      }}
    >
      {state?.error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</div>}

      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <label className="label">When <span className="text-rose-500">*</span></label>
          <Segmented name="when" value={when} onChange={setWhen} options={[["later", "Schedule a workshop"], ["now", "Already conducted"]]} />
        </div>

        <div>
          <label className="label" htmlFor="prospectId">School / institute <span className="text-rose-500">*</span></label>
          <SearchSelect id="prospectId" name="prospectId" defaultValue={defaultProspectId ?? ""} className="input" required>
            <option value="" disabled>Select school or institute…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </SearchSelect>
          <p className="mt-1 text-xs text-slate-500">Not listed? <Link href="/prospects/new" className="text-brand-600 hover:underline">Add it first</Link>.</p>
        </div>

        {!later && inPerson && <GpsCheckIn hint="At the school? Check in to record your location." />}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="workshopTopic">Topic <span className="text-rose-500">*</span></label>
            <SearchSelect id="workshopTopic" name="workshopTopic" className="input" defaultValue="Robotics & AI">
              {WORKSHOP_TOPICS.map((t) => <option key={t}>{t}</option>)}
            </SearchSelect>
          </div>
          <div>
            <label className="label" htmlFor="mode">How <span className="text-rose-500">*</span></label>
            <SearchSelect id="mode" name="mode" className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option>In-person</option>
              <option>Online</option>
            </SearchSelect>
          </div>
          <WorkshopFormatFields />
          <div>
            <label className="label" htmlFor="scheduledAt">Date & time {later && <span className="text-rose-500">*</span>}</label>
            <input id="scheduledAt" name="scheduledAt" type="datetime-local" key={when} defaultValue={later ? "" : toLocalInput(new Date())} className="input" required={later} />
          </div>
          <div>
            <label className="label" htmlFor="durationMins">Duration (minutes)</label>
            <input id="durationMins" name="durationMins" type="number" min={15} step={15} defaultValue={90} className="input" />
          </div>
          <div className="sm:col-span-2">
            <span className="label">Grades covered</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {NEP_STAGES.filter((s) => s.key !== "Pre-Primary").map((s) => (
                <label key={s.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="workshopGrades" value={s.key} className="accent-brand-600" />
                  <span>{s.name} <span className="text-xs text-slate-500">({s.range})</span></span>
                </label>
              ))}
            </div>
          </div>
          {later && (
            <div>
              <label className="label" htmlFor="workshopStudents">Expected students</label>
              <input id="workshopStudents" name="workshopStudents" type="number" min={1} step={1} inputMode="numeric" className="input" />
            </div>
          )}
          <div>
            <label className="label" htmlFor="workshopTrainer">Trainer</label>
            <input id="workshopTrainer" name="workshopTrainer" className="input" placeholder="Who conducts the workshop" />
          </div>
          <div>
            <label className="label" htmlFor="attendees">School contact</label>
            <input id="attendees" name="attendees" className="input" placeholder="Principal, coordinator…" />
          </div>
          <div>
            <label className="label" htmlFor="location">{inPerson ? "Venue" : "Meeting link"}</label>
            <input id="location" name="location" className="input" placeholder={inPerson ? "e.g. School auditorium, computer lab" : ""} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="agenda">Plan / notes</label>
            <input id="agenda" name="agenda" className="input" placeholder="e.g. Line-follower robot demo + AI image recognition for Grades 6–8" />
          </div>
          {later && team.length > 1 && (
            <div>
              <label className="label" htmlFor="ownerId">Assigned to</label>
              <SearchSelect id="ownerId" name="ownerId" defaultValue={currentUserId} className="input">
                {team.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </SearchSelect>
            </div>
          )}
        </div>
      </section>

      {!later && (
        <section className="card space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <WorkshopResultFields />
          </div>
          <div>
            <label className="label" htmlFor="minutes">How it went</label>
            <textarea id="minutes" name="minutes" rows={3} className="input" placeholder="Response from students and management, questions asked…" />
          </div>
          <div>
            <label className="label" htmlFor="nextSteps">Next steps</label>
            <textarea id="nextSteps" name="nextSteps" rows={2} className="input" placeholder="What was agreed?" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="nextFollowUpAt">Next follow-up</label>
              <input id="nextFollowUpAt" name="nextFollowUpAt" type="datetime-local" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="nextFollowUpType">Follow-up type</label>
              <SearchSelect id="nextFollowUpType" name="nextFollowUpType" className="input">
                {FOLLOWUP_TYPES.map((t) => <option key={t}>{t}</option>)}
              </SearchSelect>
            </div>
          </div>
          <PhotoPicker name="photos" label="Workshop photos" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={changeStage} onChange={(e) => setChangeStage(e.target.checked)} className="accent-brand-600" />
            Also update the sales status
          </label>
          {changeStage ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SearchSelect name="stageId" className="input" defaultValue="">
                <option value="" disabled>New status…</option>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </SearchSelect>
              <input name="stageRemarks" className="input" placeholder="Reason for the change" />
            </div>
          ) : (
            <p className="text-xs text-slate-500">Without a manual change, the record moves to Workshop Done if it is not past that already.</p>
          )}
        </section>
      )}

      <div className="pb-safe sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Link href="/workshops" className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending || preparing}>
          {preparing ? "Preparing photos…" : pending ? "Saving…" : later ? "Schedule workshop" : "Save workshop"}
        </button>
      </div>
    </form>
  );
}
