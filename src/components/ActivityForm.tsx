"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { createActivity } from "@/server/activity-actions";
import { ACTIVITY_OUTCOMES, ACTIVITY_PURPOSES, FOLLOWUP_TYPES, KIND_MEETING, KIND_VISIT, MEETING_MODES } from "@/lib/constants";
import { compressFormImages } from "@/lib/client-image";
import { SearchSelect } from "@/components/SearchSelect";
import { PhotoPicker } from "@/components/PhotoPicker";
import { GpsCheckIn } from "@/components/GpsCheckIn";

type Opt = { id: string; label: string };

export function toLocalInput(d: Date) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function Segmented<T extends string>({ name, value, onChange, options }: { name: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm" role="radiogroup">
      <input type="hidden" name={name} value={value} />
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`tap flex-1 whitespace-nowrap rounded-md px-3 py-2 ${value === v ? "bg-white font-medium text-brand-700 shadow-sm" : "text-slate-600"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function ActivityForm({
  schools, stages, team, currentUserId, defaultProspectId, defaultKind,
}: {
  schools: Opt[]; stages: Opt[]; team: Opt[]; currentUserId: string; defaultProspectId?: string; defaultKind?: string;
}) {
  const [state, action, pending] = useActionState(createActivity, undefined);
  const [, startTransition] = useTransition();
  const [kind, setKindRaw] = useState(defaultKind === KIND_MEETING ? KIND_MEETING : KIND_VISIT);
  const [when, setWhen] = useState<"now" | "later">(defaultKind === KIND_MEETING ? "later" : "now");
  const [whenTouched, setWhenTouched] = useState(false);
  const [mode, setMode] = useState("In-person");
  const [changeStage, setChangeStage] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const isVisit = kind === KIND_VISIT;
  const inPerson = isVisit || mode === "In-person";
  const later = when === "later";

  const setKind = (k: string) => {
    setKindRaw(k);
    if (k === KIND_VISIT) setMode("In-person");
    // Visits are usually logged on the spot, meetings usually planned ahead.
    if (!whenTouched) setWhen(k === KIND_VISIT ? "now" : "later");
  };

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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Type <span className="text-rose-500">*</span></label>
            <Segmented name="kind" value={kind} onChange={setKind} options={[[KIND_VISIT, "Field visit"], [KIND_MEETING, "Meeting"]]} />
          </div>
          <div>
            <label className="label">When <span className="text-rose-500">*</span></label>
            <Segmented name="when" value={when} onChange={(v) => { setWhen(v); setWhenTouched(true); }}
              options={[["now", "Done / now"], ["later", "Schedule for later"]]} />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="prospectId">School / institute <span className="text-rose-500">*</span></label>
          <SearchSelect id="prospectId" name="prospectId" defaultValue={defaultProspectId ?? ""} className="input" required>
            <option value="" disabled>Select school or institute…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </SearchSelect>
          <p className="mt-1 text-xs text-slate-500">Not listed? <Link href="/prospects/new" className="text-brand-600 hover:underline">Add it first</Link>.</p>
        </div>

        {!later && inPerson && <GpsCheckIn />}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="purpose">Purpose <span className="text-rose-500">*</span></label>
            <SearchSelect id="purpose" name="purpose" className="input" defaultValue={isVisit ? "Follow-up" : "Product Demo"} key={kind}>
              {ACTIVITY_PURPOSES.map((t) => <option key={t}>{t}</option>)}
            </SearchSelect>
          </div>
          {isVisit ? <input type="hidden" name="mode" value="In-person" /> : (
            <div>
              <label className="label" htmlFor="mode">How <span className="text-rose-500">*</span></label>
              <SearchSelect id="mode" name="mode" className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
                {MEETING_MODES.map((t) => <option key={t}>{t}</option>)}
              </SearchSelect>
            </div>
          )}
          <div>
            <label className="label" htmlFor="scheduledAt">Date & time {later && <span className="text-rose-500">*</span>}</label>
            <input id="scheduledAt" name="scheduledAt" type="datetime-local" key={when} defaultValue={later ? "" : toLocalInput(new Date())} className="input" required={later} />
          </div>
          {later && (
            <div>
              <label className="label" htmlFor="durationMins">Duration (minutes)</label>
              <input id="durationMins" name="durationMins" type="number" min={5} step={5} defaultValue={isVisit ? 30 : 45} className="input" />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="label" htmlFor="agenda">{later ? "Agenda" : "Purpose in your words"}</label>
            <input id="agenda" name="agenda" className="input" placeholder="e.g. Introduce JEE Foundation to the principal" />
          </div>
          {later ? (
            <>
              <div>
                <label className="label" htmlFor="location">{inPerson ? "Location" : "Meeting link or number"}</label>
                <input id="location" name="location" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="attendees">Who you will meet</label>
                <input id="attendees" name="attendees" className="input" placeholder="Principal, Trustee…" />
              </div>
              {team.length > 1 && (
                <div>
                  <label className="label" htmlFor="ownerId">Assigned to</label>
                  <SearchSelect id="ownerId" name="ownerId" defaultValue={currentUserId} className="input">
                    {team.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                  </SearchSelect>
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="personMet">Person met</label>
                <input id="personMet" name="personMet" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="personMetRole">Their designation</label>
                <input id="personMetRole" name="personMetRole" className="input" placeholder="Principal, Coordinator, Trustee…" />
              </div>
            </>
          )}
        </div>
      </section>

      {!later && (
        <section className="card space-y-4 p-4 sm:p-5">
          <div>
            <label className="label" htmlFor="outcome">Outcome <span className="text-rose-500">*</span></label>
            <SearchSelect id="outcome" name="outcome" className="input" defaultValue="" required>
              <option value="" disabled>Select outcome…</option>
              {ACTIVITY_OUTCOMES.map((t) => <option key={t}>{t}</option>)}
            </SearchSelect>
          </div>
          <div>
            <label className="label" htmlFor="minutes">Discussion notes {!isVisit && <span className="text-rose-500">*</span>}</label>
            <textarea id="minutes" name="minutes" rows={3} className="input" required={!isVisit} />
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
          <PhotoPicker name="photos" />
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
            <p className="text-xs text-slate-500">
              {isVisit
                ? "Without a manual change, a new prospect moves to Contact Attempted (or Connected if you met someone)."
                : "Without a manual change, the record moves to Meeting Completed if it is not past that already."}
            </p>
          )}
        </section>
      )}

      <div className="pb-safe sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Link href="/visits" className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending || preparing}>
          {preparing ? "Preparing photos…" : pending ? "Saving…" : later ? `Schedule ${isVisit ? "visit" : "meeting"}` : `Save ${isVisit ? "visit" : "meeting"}`}
        </button>
      </div>
    </form>
  );
}
