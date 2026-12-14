"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { COUNTRIES, GEO, STATES } from "@/lib/geo";
import { PRIORITIES } from "@/lib/constants";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, DELIVERY_MODES, EXAMS, WORDS, accountTypeOf, parseExams, type AccountType } from "@/lib/account-type";
import { NEP_STAGES, parseStages } from "@/lib/nep-stages";
import { BOARDS, BOARD_LABELS, MEDIUMS, mapsSearchLink, parseMapsCoordinates } from "@/lib/school-profile";
import { formatDate } from "@/lib/format";
import { checkEmail, checkPhone, checkProspectContacts } from "@/lib/contact-validation";
import { checkDuplicates, saveProspect, type DuplicateView } from "@/server/prospect-actions";
import { Icon } from "./Icon";
import { SearchSelect } from "@/components/SearchSelect";

type Option = { id: string; name: string };
type UserOption = { id: string; name: string; managerId: string | null };
type Contact = { name: string; designation?: string; department?: string; phone?: string; email?: string; isDecisionMaker?: boolean };

export type ProspectFormValues = Partial<{
  id: string; crmId: string; accountType: string; exams: string; deliveryMode: string | null;
  schoolName: string; category: string | null; schoolType: string | null;
  website: string | null; email: string | null; phone: string | null; address: string | null; pinCode: string | null;
  country: string; state: string | null; district: string | null; city: string | null; area: string | null;
  latitude: number | null; longitude: number | null; mapsUrl: string | null;
  studentCount: number | null; branchCount: number | null; grades: string; affiliationNo: string | null;
  managementName: string | null; principalName: string | null; principalPhone: string | null; principalEmail: string | null;
  coordinatorName: string | null; coordinatorPhone: string | null; coordinatorEmail: string | null;
  mediumOfInstruction: string | null; establishedYear: number | null; teacherCount: number | null;
  feeMin: number | null; feeMax: number | null; facilities: string; currentPartners: string | null;
  leadSourceId: string | null; channelId: string | null; assignedToId: string | null; reportingManagerId: string | null;
  priority: string; estimatedPotential: number | null; remarks: string | null; programmeOther: string | null;
  createdAt: Date;
  programmeIds: string[]; contacts: Contact[];
}>;

const PHONE_HINT = "Mobile or 0STD-number";

const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));

function Fieldset({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="card p-4 sm:p-5">
      <legend className="sr-only">{title}</legend>
      <h2 className="mb-4 text-sm font-semibold text-slate-800">{title}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function F({ label, name, error, required, className, children }: {
  label: string; name: string; error?: string; required?: boolean; className?: string; children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      {children}
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

export function ProspectForm({
  initial, sources, channels, programmes, users, managers, canAssign, currentUserId,
}: {
  initial?: ProspectFormValues; sources: Option[]; channels: Option[]; programmes: Option[];
  users: UserOption[]; managers: UserOption[]; canAssign: boolean; currentUserId: string;
}) {
  const isEdit = !!initial?.id;
  const [accountType, setAccountType] = useState<AccountType>(accountTypeOf(initial?.accountType));
  const w = WORDS[accountType];
  const coaching = accountType === "Coaching";
  const [state, formAction, pending] = useActionState(saveProspect, undefined);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [stateName, setStateName] = useState(v(initial?.state) || "Gujarat");
  const [district, setDistrict] = useState(v(initial?.district));
  const [city, setCity] = useState(v(initial?.city));
  const districts = useMemo(() => Object.keys(GEO[stateName] ?? {}).sort(), [stateName]);
  const cities = useMemo(() => GEO[stateName]?.[district] ?? [], [stateName, district]);

  const [assignedTo, setAssignedTo] = useState(v(initial?.assignedToId) || currentUserId);
  const [manager, setManager] = useState(v(initial?.reportingManagerId) || managers.find((u) => u.id === (v(initial?.assignedToId) || currentUserId))?.managerId || "");

  const [contacts, setContacts] = useState<Contact[]>(initial?.contacts ?? []);
  const [mapsNote, setMapsNote] = useState<string | null>(null);
  const setCoords = (lat: number, lng: number) => {
    const f = formRef.current!;
    (f.elements.namedItem("latitude") as HTMLInputElement).value = lat.toFixed(6);
    (f.elements.namedItem("longitude") as HTMLInputElement).value = lng.toFixed(6);
  };
  const readMapsLink = (url: string) => {
    if (!url.trim()) return setMapsNote(null);
    const c = parseMapsCoordinates(url);
    if (c) { setCoords(c.lat, c.lng); setMapsNote(`Location set from the link: ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`); }
    else setMapsNote(`Short links don't include coordinates. Open the link, then copy the full address-bar URL, or tap "Use my current location" at the ${w.noun}.`);
  };
  const findOnMaps = () => {
    const f = formRef.current!;
    const val = (k: string) => (f.elements.namedItem(k) as HTMLInputElement | null)?.value;
    window.open(mapsSearchLink([val("schoolName"), val("area"), city, district, stateName]), "_blank", "noopener");
  };
  const [programmeIds, setProgrammeIds] = useState<string[]>(initial?.programmeIds ?? []);
  const otherProgramme = programmes.find((p) => p.name === "Other");

  const [liveDuplicates, setLiveDuplicates] = useState<DuplicateView[]>([]);
  const duplicates = state?.duplicates ?? liveDuplicates;
  // Errors found in the browser override the server's for the same field ("" = fixed since).
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [clientMessage, setClientMessage] = useState<string | null>(null);
  useEffect(() => { setClientErrors({}); setClientMessage(null); }, [state]);
  const errors: Record<string, string> = Object.fromEntries(
    Object.entries({ ...(state?.fieldErrors ?? {}), ...clientErrors }).filter(([, msg]) => msg),
  );
  const setFieldError = (key: string, msg: string) => setClientErrors((e) => ({ ...e, [key]: msg }));

  /** On leaving a phone/email box: show the problem, or tidy the number into the standard format. */
  const checkField = (kind: "phone" | "email") => (e: React.FocusEvent<HTMLInputElement>) => {
    const r = kind === "phone" ? checkPhone(e.target.value) : checkEmail(e.target.value);
    if (r.ok) { e.target.value = r.value ?? ""; setFieldError(e.target.name, ""); }
    else setFieldError(e.target.name, r.error);
  };

  // Live duplicate check (new prospects only) once the key identifiers are filled.
  const runCheck = () => {
    if (isEdit || !formRef.current) return;
    const fd = new FormData(formRef.current);
    const get = (k: string) => String(fd.get(k) ?? "").trim() || null;
    const schoolName = get("schoolName");
    if (!schoolName || schoolName.length < 3) return setLiveDuplicates([]);
    checkDuplicates({
      schoolName, city: get("city"), pinCode: get("pinCode"), phone: get("phone"), email: get("email"), affiliationNo: get("affiliationNo"),
    }).then(setLiveDuplicates).catch(() => {});
  };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scheduleCheck = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(runCheck, 500);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const submit = (e: React.FormEvent<HTMLFormElement>, confirm = false) => {
    e.preventDefault();
    if (confirmRef.current) confirmRef.current.value = confirm ? "yes" : "";
    const fd = new FormData(formRef.current!);
    const named = contacts.filter((c) => c.name?.trim());
    const check = checkProspectContacts((k) => String(fd.get(k) ?? ""), contacts);
    const blocking = Object.entries(check.errors).filter(([k]) => {
      const m = k.match(/^contacts\.(\d+)\./);
      return !m || named.includes(contacts[Number(m[1])]);
    });
    if (blocking.length) {
      setClientErrors(Object.fromEntries(blocking));
      setClientMessage("Please fix the highlighted phone numbers and emails.");
      const first = blocking[0][0];
      const el = first.startsWith("contacts.") ? formRef.current!.querySelector<HTMLElement>(`[data-err="${first}"]`) : (formRef.current!.elements.namedItem(first) as HTMLElement | null);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
      return;
    }
    setClientMessage(null);
    startTransition(() => formAction(fd));
  };

  return (
    <form ref={formRef} onSubmit={(e) => submit(e)} onChange={scheduleCheck} className="space-y-5" noValidate>
      {isEdit && <input type="hidden" name="id" value={initial!.id} />}
      <input type="hidden" name="confirmDuplicate" ref={confirmRef} />
      <input type="hidden" name="contacts" value={JSON.stringify(contacts)} />

      {(clientMessage ?? state?.error) && !(duplicates.length && !clientMessage) && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{clientMessage ?? state?.error}</div>
      )}

      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-2 text-amber-900">
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold">Possible duplicate{duplicates.length > 1 ? "s" : ""} found</p>
              <p className="text-xs text-amber-800">Check these existing records before creating a new one. Matches across all teams are shown.</p>
              <ul className="mt-3 divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white">
                {duplicates.map((d) => (
                  <li key={d.id} className="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="font-medium">{d.schoolName}</span>{" "}
                      <span className="text-xs text-slate-500">{d.crmId} · {[d.city, d.pinCode].filter(Boolean).join(" ")} · {d.owner ?? "Unassigned"} · {d.stage}</span>
                      <div className="text-xs text-slate-600">{d.reasons.join(", ")}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge ${d.level === "strong" ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
                        {d.level === "strong" ? "Likely duplicate" : "Possible"} · {d.score}
                      </span>
                      {d.canView && <Link href={`/prospects/${d.id}`} target="_blank" className="text-xs font-medium text-brand-600 hover:underline">Open</Link>}
                    </div>
                  </li>
                ))}
              </ul>
              {state?.duplicates && (
                <button type="button" className="btn-secondary mt-3" disabled={pending}
                  onClick={(e) => submit(e as unknown as React.FormEvent<HTMLFormElement>, true)}>
                  This is a different {w.noun}, create anyway
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <fieldset className="card p-4 sm:p-5">
        <legend className="sr-only">Account type</legend>
        <h2 className="mb-1 text-sm font-semibold text-slate-800">What are you adding?</h2>
        <p className="mb-3 text-xs text-slate-500">The form below shows the fields that fit the type.</p>
        <div className="grid grid-cols-2 gap-2 sm:max-w-md">
          {ACCOUNT_TYPES.map((t) => (
            <label key={t} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:font-medium">
              <input type="radio" name="accountType" value={t} checked={accountType === t} onChange={() => setAccountType(t)} className="sr-only" />
              <Icon name={t === "Coaching" ? "book" : "school"} className="h-4 w-4" />
              {ACCOUNT_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <Fieldset title="Basic information">
        <F label={`${w.Noun} name`} name="schoolName" required error={errors.schoolName} className="sm:col-span-2">
          <input id="schoolName" name="schoolName" defaultValue={v(initial?.schoolName)} className="input" required autoFocus={!isEdit} />
        </F>
        <F label="CRM ID" name="crmId">
          <input id="crmId" className="input bg-slate-50" value={initial?.crmId ?? "Auto-generated on save"} readOnly />
        </F>
        {!coaching && (
          <F label="Board" name="category">
            <SearchSelect id="category" name="category" defaultValue={v(initial?.category)} className="input">
              <option value="">Select…</option>
              {BOARDS.map((c) => <option key={c} value={c}>{BOARD_LABELS[c] ?? c}</option>)}
            </SearchSelect>
          </F>
        )}
        <F label={w.typeField} name="schoolType">
          <SearchSelect key={accountType} id="schoolType" name="schoolType" defaultValue={w.types.includes(v(initial?.schoolType)) ? v(initial?.schoolType) : ""} className="input">
            <option value="">Select…</option>
            {w.types.map((c) => <option key={c}>{c}</option>)}
          </SearchSelect>
        </F>
        {coaching && (
          <F label="Teaching mode" name="deliveryMode">
            <SearchSelect id="deliveryMode" name="deliveryMode" defaultValue={v(initial?.deliveryMode)} className="input">
              <option value="">Select…</option>
              {DELIVERY_MODES.map((c) => <option key={c}>{c}</option>)}
            </SearchSelect>
          </F>
        )}
        <F label="Website" name="website">
          <input id="website" name="website" type="url" defaultValue={v(initial?.website)} className="input" placeholder="https://" />
        </F>
        <F label={`${w.Noun} email`} name="email" error={errors.email}>
          <input id="email" name="email" type="email" defaultValue={v(initial?.email)} className="input" placeholder={coaching ? "name@institute.in" : "name@school.in"} onBlur={checkField("email")} />
        </F>
        <F label={`${w.Noun} phone`} name="phone" error={errors.phone}>
          <input id="phone" name="phone" type="tel" defaultValue={v(initial?.phone)} className="input" placeholder={PHONE_HINT} onBlur={checkField("phone")} />
        </F>
        <F label="PIN code" name="pinCode">
          <input id="pinCode" name="pinCode" inputMode="numeric" maxLength={6} defaultValue={v(initial?.pinCode)} className="input" />
        </F>
        <F label="Address" name="address" className="sm:col-span-2 lg:col-span-3">
          <textarea id="address" name="address" rows={2} defaultValue={v(initial?.address)} className="input" />
        </F>
      </Fieldset>

      <Fieldset title="Geography">
        <F label="Country" name="country">
          <SearchSelect id="country" name="country" defaultValue={v(initial?.country) || "India"} className="input">
            {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
          </SearchSelect>
        </F>
        <F label="State" name="state">
          <SearchSelect id="state" name="state" value={stateName} className="input"
            onChange={(e) => { setStateName(e.target.value); setDistrict(""); setCity(""); }}>
            <option value="">Select…</option>
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </SearchSelect>
        </F>
        <F label="District" name="district">
          <SearchSelect id="district" name="district" value={district} className="input" disabled={!districts.length}
            onChange={(e) => { setDistrict(e.target.value); setCity(""); }}>
            <option value="">{districts.length ? "Select…" : "Select a state first"}</option>
            {districts.map((d) => <option key={d}>{d}</option>)}
          </SearchSelect>
        </F>
        <F label="City" name="city">
          <input id="city" name="city" list="city-options" value={city} onChange={(e) => setCity(e.target.value)} className="input"
            placeholder={district ? "Pick or type a city" : "Select a district first"} />
          <datalist id="city-options">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </F>
        <F label="Area / locality" name="area">
          <input id="area" name="area" defaultValue={v(initial?.area)} className="input" />
        </F>
        <F label="Google Maps link" name="mapsUrl" className="sm:col-span-2 lg:col-span-3">
          <div className="flex gap-2">
            <input id="mapsUrl" name="mapsUrl" type="url" defaultValue={v(initial?.mapsUrl)} className="input" placeholder={`Paste the ${w.noun}'s Google Maps link`}
              onBlur={(e) => readMapsLink(e.target.value)} onPaste={(e) => readMapsLink(e.clipboardData.getData("text"))} />
            <button type="button" className="btn-secondary shrink-0" onClick={findOnMaps} title={`Search Google Maps for this ${w.noun}`}>
              <Icon name="map" className="h-4 w-4" /> Find
            </button>
          </div>
          {mapsNote && <p className="mt-1 text-xs text-slate-500">{mapsNote}</p>}
        </F>
        <F label="Latitude" name="latitude">
          <input id="latitude" name="latitude" inputMode="decimal" defaultValue={v(initial?.latitude)} className="input" />
        </F>
        <F label="Longitude" name="longitude">
          <input id="longitude" name="longitude" inputMode="decimal" defaultValue={v(initial?.longitude)} className="input" />
        </F>
        <div className="flex items-end">
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => {
            navigator.geolocation?.getCurrentPosition((pos) => setCoords(pos.coords.latitude, pos.coords.longitude));
          }}>Use my current location</button>
        </div>
      </Fieldset>

      <Fieldset title={w.profile}>
        {coaching && (
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="label">Courses / exams offered</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {EXAMS.map((e) => (
                <label key={e.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="exams" value={e.key} defaultChecked={parseExams(initial?.exams).includes(e.key)} className="accent-brand-600" />
                  {e.label}
                </label>
              ))}
            </div>
          </div>
        )}
        <F label={coaching ? w.students : "Approx. number of students"} name="studentCount">
          <input id="studentCount" name="studentCount" type="number" min={0} defaultValue={v(initial?.studentCount)} className="input" />
        </F>
        <F label={w.branches} name="branchCount">
          <input id="branchCount" name="branchCount" type="number" min={0} defaultValue={v(initial?.branchCount)} className="input" />
        </F>
        {!coaching && (
          <F label="Board affiliation number" name="affiliationNo">
            <input id="affiliationNo" name="affiliationNo" defaultValue={v(initial?.affiliationNo)} className="input" />
          </F>
        )}
        <F label={w.teachers} name="teacherCount">
          <input id="teacherCount" name="teacherCount" type="number" min={0} defaultValue={v(initial?.teacherCount)} className="input" />
        </F>
        <F label="Medium of instruction" name="mediumOfInstruction">
          <SearchSelect id="mediumOfInstruction" name="mediumOfInstruction" defaultValue={v(initial?.mediumOfInstruction)} className="input">
            <option value="">Select…</option>
            {MEDIUMS.map((m) => <option key={m}>{m}</option>)}
          </SearchSelect>
        </F>
        <F label="Year established" name="establishedYear" error={errors.establishedYear}>
          <input id="establishedYear" name="establishedYear" type="number" min={1800} max={new Date().getFullYear()} defaultValue={v(initial?.establishedYear)} className="input" placeholder="e.g. 2004" />
        </F>
        <F label={w.fee} name="feeMin" className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2">
            <input id="feeMin" name="feeMin" inputMode="numeric" defaultValue={v(initial?.feeMin)} className="input" placeholder="From" aria-label="Fee from" />
            <span className="text-slate-400">–</span>
            <input id="feeMax" name="feeMax" inputMode="numeric" defaultValue={v(initial?.feeMax)} className="input" placeholder="To" aria-label="Fee to" />
          </div>
        </F>
        <F label={w.partners} name="currentPartners" className="sm:col-span-2">
          <input id="currentPartners" name="currentPartners" defaultValue={v(initial?.currentPartners)} className="input" placeholder={w.partnersHint} />
        </F>
        <div className="sm:col-span-2 lg:col-span-3">
          <span className="label">Facilities</span>
          <div key={accountType} className="flex flex-wrap gap-2">
            {w.facilities.map((f) => (
              <label key={f} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="checkbox" name="facilities" value={f} defaultChecked={initial?.facilities?.split(",").includes(f)} className="accent-brand-600" />
                {f}
              </label>
            ))}
          </div>
        </div>
        {!coaching && <div className="sm:col-span-2 lg:col-span-3">
          <span className="label">Grades</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {NEP_STAGES.map((s) => (
              <label key={s.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="checkbox" name="grades" value={s.key} defaultChecked={parseStages(initial?.grades).includes(s.key)} className="accent-brand-600" />
                <span>{s.name} <span className="text-xs text-slate-500">({s.range})</span></span>
              </label>
            ))}
          </div>
        </div>}
        <F label={w.management} name="managementName" className="sm:col-span-2 lg:col-span-3">
          <input id="managementName" name="managementName" defaultValue={v(initial?.managementName)} className="input" />
        </F>
        <F label={`${w.head} name`} name="principalName">
          <input id="principalName" name="principalName" defaultValue={v(initial?.principalName)} className="input" />
        </F>
        <F label={`${w.headShort} contact number`} name="principalPhone" error={errors.principalPhone}>
          <input id="principalPhone" name="principalPhone" type="tel" defaultValue={v(initial?.principalPhone)} className="input" placeholder={PHONE_HINT} onBlur={checkField("phone")} />
        </F>
        <F label={`${w.headShort} email`} name="principalEmail" error={errors.principalEmail}>
          <input id="principalEmail" name="principalEmail" type="email" defaultValue={v(initial?.principalEmail)} className="input" placeholder={coaching ? "name@institute.in" : "name@school.in"} onBlur={checkField("email")} />
        </F>
        <F label={`${w.coordinator} name`} name="coordinatorName">
          <input id="coordinatorName" name="coordinatorName" defaultValue={v(initial?.coordinatorName)} className="input" />
        </F>
        <F label={`${w.coordinatorShort} contact number`} name="coordinatorPhone" error={errors.coordinatorPhone}>
          <input id="coordinatorPhone" name="coordinatorPhone" type="tel" defaultValue={v(initial?.coordinatorPhone)} className="input" placeholder={PHONE_HINT} onBlur={checkField("phone")} />
        </F>
        <F label={`${w.coordinatorShort} email`} name="coordinatorEmail" error={errors.coordinatorEmail}>
          <input id="coordinatorEmail" name="coordinatorEmail" type="email" defaultValue={v(initial?.coordinatorEmail)} className="input" placeholder={coaching ? "name@institute.in" : "name@school.in"} onBlur={checkField("email")} />
        </F>
        <div className="sm:col-span-2 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">{coaching ? "Centre heads, faculty and other contacts" : "Coordinators, faculty and other contacts"}</span>
            <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setContacts([...contacts, { name: "" }])}>
              <Icon name="plus" className="h-3.5 w-3.5" /> Add contact
            </button>
          </div>
          {contacts.length === 0 && <p className="text-xs text-slate-400">No additional contacts.</p>}
          <div className="space-y-2">
            {contacts.map((c, i) => {
              const set = (patch: Partial<Contact>) => setContacts(contacts.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto_auto]">
                  <input placeholder="Name" value={c.name ?? ""} className="input" onChange={(e) => set({ name: e.target.value })} />
                  <input placeholder="Designation" list="contact-roles" value={c.designation ?? ""} className="input" onChange={(e) => set({ designation: e.target.value })} />
                  <input placeholder="Subject / section" value={c.department ?? ""} className="input" onChange={(e) => set({ department: e.target.value })} />
                  <div data-err={`contacts.${i}.phone`} tabIndex={-1}>
                    <input placeholder="Phone" type="tel" value={c.phone ?? ""} aria-label="Contact phone"
                      className={`input ${errors[`contacts.${i}.phone`] ? "border-rose-400" : ""}`}
                      onChange={(e) => set({ phone: e.target.value })}
                      onBlur={(e) => {
                        const r = checkPhone(e.target.value);
                        if (r.ok) set({ phone: r.value ?? "" });
                        setFieldError(`contacts.${i}.phone`, r.ok ? "" : r.error);
                      }} />
                    {errors[`contacts.${i}.phone`] && <p className="mt-1 text-xs text-rose-600">{errors[`contacts.${i}.phone`]}</p>}
                  </div>
                  <div data-err={`contacts.${i}.email`} tabIndex={-1}>
                    <input placeholder="Email" type="email" value={c.email ?? ""} aria-label="Contact email"
                      className={`input ${errors[`contacts.${i}.email`] ? "border-rose-400" : ""}`}
                      onChange={(e) => set({ email: e.target.value })}
                      onBlur={(e) => {
                        const r = checkEmail(e.target.value);
                        if (r.ok) set({ email: r.value ?? "" });
                        setFieldError(`contacts.${i}.email`, r.ok ? "" : r.error);
                      }} />
                    {errors[`contacts.${i}.email`] && <p className="mt-1 text-xs text-rose-600">{errors[`contacts.${i}.email`]}</p>}
                  </div>
                  <label className="flex items-center gap-1.5 whitespace-nowrap px-1 text-xs text-slate-600">
                    <input type="checkbox" checked={!!c.isDecisionMaker} className="accent-brand-600" onChange={(e) => set({ isDecisionMaker: e.target.checked })} />
                    Decision maker
                  </label>
                  <button type="button" className="btn-ghost" aria-label="Remove contact" onClick={() => {
                    setContacts(contacts.filter((_, j) => j !== i));
                    setClientErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(errors).filter((k) => k.startsWith("contacts.")).map((k) => [k, ""])) }));
                  }}>
                    <Icon name="x" />
                  </button>
                </div>
              );
            })}
          </div>
          <datalist id="contact-roles">{w.contactRoles.map((r) => <option key={r} value={r} />)}</datalist>
        </div>
      </Fieldset>

      <Fieldset title="Lead information">
        <F label="Lead source" name="leadSourceId">
          <SearchSelect id="leadSourceId" name="leadSourceId" defaultValue={v(initial?.leadSourceId)} className="input">
            <option value="">Select…</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </SearchSelect>
        </F>
        <F label="Prospect channel" name="channelId">
          <SearchSelect id="channelId" name="channelId" defaultValue={v(initial?.channelId)} className="input">
            <option value="">Select…</option>
            {channels.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </SearchSelect>
        </F>
        <F label="Lead priority" name="priority" error={errors.priority}>
          <div className="flex gap-2">
            {PRIORITIES.map((p) => (
              <label key={p} className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:font-medium">
                <input type="radio" name="priority" value={p} defaultChecked={(initial?.priority ?? "Warm") === p} className="sr-only" />
                {p}
              </label>
            ))}
          </div>
        </F>
        <F label="Assigned salesperson" name="assignedToId">
          <SearchSelect id="assignedToId" name="assignedToId" value={assignedTo} disabled={!canAssign} className="input"
            onChange={(e) => {
              setAssignedTo(e.target.value);
              setManager(managers.find((u) => u.id === e.target.value)?.managerId ?? "");
            }}>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </SearchSelect>
          {!canAssign && <input type="hidden" name="assignedToId" value={assignedTo} />}
        </F>
        <F label="Reporting manager" name="reportingManagerId">
          <SearchSelect id="reportingManagerId" name="reportingManagerId" value={manager} disabled={!canAssign} className="input"
            onChange={(e) => setManager(e.target.value)}>
            <option value="">—</option>
            {managers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </SearchSelect>
          {!canAssign && <input type="hidden" name="reportingManagerId" value={manager} />}
        </F>
        <F label="Date of prospect creation" name="createdAt">
          <input id="createdAt" className="input bg-slate-50" readOnly
            value={formatDate(initial?.createdAt ?? new Date())} />
        </F>
        <F label="Estimated business potential (₹)" name="estimatedPotential">
          <input id="estimatedPotential" name="estimatedPotential" inputMode="numeric" defaultValue={v(initial?.estimatedPotential)} className="input" />
        </F>
        <F label="Remarks" name="remarks" className="sm:col-span-2">
          <textarea id="remarks" name="remarks" rows={2} defaultValue={v(initial?.remarks)} className="input" />
        </F>
      </Fieldset>

      <fieldset className="card p-4 sm:p-5">
        <h2 className="mb-1 text-sm font-semibold text-slate-800">Interested programmes</h2>
        <p className="mb-4 text-xs text-slate-500">Select every programme the {w.noun} is interested in.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {programmes.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
              <input type="checkbox" name="programmes" value={p.id} className="accent-brand-600"
                checked={programmeIds.includes(p.id)}
                onChange={(e) => setProgrammeIds(e.target.checked ? [...programmeIds, p.id] : programmeIds.filter((x) => x !== p.id))} />
              {p.name}
            </label>
          ))}
        </div>
        {otherProgramme && programmeIds.includes(otherProgramme.id) && (
          <input name="programmeOther" defaultValue={v(initial?.programmeOther)} placeholder="Describe the other programme" className="input mt-3" />
        )}
      </fieldset>

      <div className="pb-safe sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Link href={isEdit ? `/prospects/${initial!.id}` : "/prospects"} className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : isEdit ? "Save changes" : "Create prospect"}</button>
      </div>
    </form>
  );
}
