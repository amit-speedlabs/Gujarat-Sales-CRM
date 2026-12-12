"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { createVisit } from "@/server/visit-actions";
import { FOLLOWUP_TYPES, VISIT_OUTCOMES, VISIT_TYPES } from "@/lib/constants";
import { Icon } from "./Icon";
import { compressFormImages } from "@/lib/client-image";
import { SearchSelect } from "@/components/SearchSelect";

type Opt = { id: string; label: string };

function toLocalInput(d: Date) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function VisitForm({ schools, stages, defaultProspectId }: { schools: Opt[]; stages: Opt[]; defaultProspectId?: string }) {
  const [state, action, pending] = useActionState(createVisit, undefined);
  const [, startTransition] = useTransition();
  const [geo, setGeo] = useState<{ lat: number; lng: number; acc: number; at: string } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const [changeStage, setChangeStage] = useState(false);
  const [preparing, setPreparing] = useState(false);

  const checkIn = () => {
    if (!navigator.geolocation) return setGeoError("This device does not support location.");
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), at: new Date().toISOString() });
        setLocating(false);
      },
      (e) => {
        setGeoError(e.code === 1 ? "Location permission was denied. Allow location access to check in." : "Could not get your location. Try again outdoors.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const photos = (form.elements.namedItem("photos") as HTMLInputElement).files;
        if (photos && photos.length > 6) return setGeoError("Attach at most 6 photos per visit.");
        setPreparing(true);
        const fd = await compressFormImages(new FormData(form));
        setPreparing(false);
        startTransition(() => action(fd));
      }}
    >
      {geo && (
        <>
          <input type="hidden" name="checkInLat" value={geo.lat} />
          <input type="hidden" name="checkInLng" value={geo.lng} />
          <input type="hidden" name="checkInAcc" value={geo.acc} />
          <input type="hidden" name="checkInAt" value={geo.at} />
        </>
      )}
      {state?.error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</div>}

      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <label className="label" htmlFor="prospectId">School <span className="text-rose-500">*</span></label>
          <SearchSelect id="prospectId" name="prospectId" defaultValue={defaultProspectId ?? ""} className="input" required>
            <option value="" disabled>Select school…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </SearchSelect>
          <p className="mt-1 text-xs text-slate-500">Not listed? <Link href="/prospects/new" className="text-brand-600 hover:underline">Add the school first</Link>.</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <div className="font-medium">GPS check-in</div>
              {geo ? (
                <div className="text-xs text-emerald-700">
                  Checked in at {new Date(geo.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {geo.lat.toFixed(5)}, {geo.lng.toFixed(5)} (±{geo.acc} m)
                </div>
              ) : (
                <div className="text-xs text-slate-500">Capture your location when you arrive at the school.</div>
              )}
              {geoError && <div className="text-xs text-rose-600">{geoError}</div>}
            </div>
            <button type="button" onClick={checkIn} className={geo ? "btn-secondary" : "btn-primary"} disabled={locating}>
              <Icon name="map" /> {locating ? "Locating…" : geo ? "Refresh location" : "Check in here"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="visitType">Visit type <span className="text-rose-500">*</span></label>
            <SearchSelect id="visitType" name="visitType" className="input" defaultValue="Follow-up Visit">
              {VISIT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </SearchSelect>
          </div>
          <div>
            <label className="label" htmlFor="visitDate">Visit date & time</label>
            <input id="visitDate" name="visitDate" type="datetime-local" defaultValue={toLocalInput(new Date())} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="purpose">Purpose</label>
            <input id="purpose" name="purpose" className="input" placeholder="e.g. Introduce JEE Foundation to the principal" />
          </div>
          <div>
            <label className="label" htmlFor="personMet">Person met</label>
            <input id="personMet" name="personMet" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="personMetRole">Their designation</label>
            <input id="personMetRole" name="personMetRole" className="input" placeholder="Principal, Coordinator, Trustee…" />
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <label className="label" htmlFor="outcome">Outcome <span className="text-rose-500">*</span></label>
          <SearchSelect id="outcome" name="outcome" className="input" defaultValue="" required>
            <option value="" disabled>Select outcome…</option>
            {VISIT_OUTCOMES.map((t) => <option key={t}>{t}</option>)}
          </SearchSelect>
        </div>
        <div>
          <label className="label" htmlFor="notes">Discussion notes</label>
          <textarea id="notes" name="notes" rows={3} className="input" />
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
        <div>
          <span className="label">Photos</span>
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-600 hover:border-brand-400">
            <Icon name="upload" className="h-5 w-5" />
            Take or attach photos (up to 6; resized automatically)
            <input type="file" name="photos" accept="image/*" capture="environment" multiple className="sr-only"
              onChange={(e) => setPreviews(Array.from(e.target.files ?? []).map((f) => URL.createObjectURL(f)))} />
          </label>
          {previews.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {previews.map((src) => <img key={src} src={src} alt="" className="h-20 w-20 rounded-lg object-cover" />)}
            </div>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={changeStage} onChange={(e) => setChangeStage(e.target.checked)} className="accent-brand-600" />
          Also update the school&apos;s sales status
        </label>
        {changeStage && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchSelect name="stageId" className="input" defaultValue="">
              <option value="" disabled>New status…</option>
              {stages.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </SearchSelect>
            <input name="stageRemarks" className="input" placeholder="Reason for the change" />
          </div>
        )}
        {!changeStage && <p className="text-xs text-slate-500">Without a manual change, a new prospect moves to Contact Attempted (or Connected if you met someone).</p>}
      </section>

      <div className="pb-safe sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Link href="/visits" className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending || preparing}>{preparing ? "Preparing photos…" : pending ? "Saving…" : "Save visit"}</button>
      </div>
    </form>
  );
}
