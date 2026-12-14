import Link from "next/link";
import { Icon } from "./Icon";
import { BOARD_LABELS, formatFeeRange, mapsEmbedSrc, mapsSearchLink, profileCompleteness, whatsappLink, type ProfileFields } from "@/lib/school-profile";
import { formatStages } from "@/lib/nep-stages";
import { mapsLink } from "@/lib/format";
import { formatExams, isCoaching } from "@/lib/account-type";

type Person = { name: string; role: string; department?: string | null; phone?: string | null; email?: string | null; decisionMaker?: boolean };

export function CompletenessMeter({ p, editHref }: { p: ProfileFields; editHref?: string }) {
  const { score, missing } = profileCompleteness(p);
  const tone = score >= 80 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-800">Profile completeness</span>
        <span className="tabular-nums font-semibold">{score}%</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${score}%` }} /></div>
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          Missing: {missing.join(", ")}.{editHref && <> <Link href={editHref} className="font-medium text-brand-600">Fill in</Link></>}
        </p>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-slate-900">{value || <span className="font-normal text-slate-400">—</span>}</div>
    </div>
  );
}

export function KeyFacts({ p }: {
  p: { accountType: string; category: string | null; studentCount: number | null; teacherCount: number | null; feeMin: number | null; feeMax: number | null;
    mediumOfInstruction: string | null; establishedYear: number | null; grades: string; branchCount: number | null; schoolType: string | null;
    exams: string; deliveryMode: string | null };
}) {
  const ratio = p.studentCount && p.teacherCount ? Math.round(p.studentCount / p.teacherCount) : null;
  const coaching = isCoaching(p.accountType);
  const branches = p.branchCount ? `${p.branchCount} ${coaching ? "centre" : "branch"}${p.branchCount > 1 ? (coaching ? "s" : "es") : ""}` : null;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {coaching
        ? <Fact label="Courses / exams" value={formatExams(p.exams) || null} />
        : <Fact label="Board" value={p.category && (BOARD_LABELS[p.category] ?? p.category)} />}
      <Fact label={coaching ? "Students enrolled" : "Students"} value={p.studentCount?.toLocaleString("en-IN")} />
      <Fact label={coaching ? "Faculty" : "Teachers"} value={p.teacherCount != null && <>{p.teacherCount.toLocaleString("en-IN")}{ratio && <span className="font-normal text-slate-500"> · 1:{ratio}</span>}</>} />
      <Fact label={coaching ? "Course fee" : "Annual fee"} value={formatFeeRange(p.feeMin, p.feeMax)} />
      <Fact label="Medium" value={p.mediumOfInstruction} />
      {coaching
        ? <Fact label="Teaching mode" value={p.deliveryMode} />
        : <Fact label="Grades" value={formatStages(p.grades) || null} />}
      <Fact label="Established" value={p.establishedYear && <>{p.establishedYear}<span className="font-normal text-slate-500"> · {new Date().getFullYear() - p.establishedYear} yrs</span></>} />
      <Fact label={coaching ? "Type / centres" : "Type / branches"} value={[p.schoolType, branches].filter(Boolean).join(" · ")} />
    </div>
  );
}

export function LocationCard({ p }: {
  p: { schoolName: string; address: string | null; area: string | null; city: string | null; district: string | null; state: string | null;
    pinCode: string | null; latitude: number | null; longitude: number | null; mapsUrl: string | null };
}) {
  const query = [p.schoolName, p.area, p.city, p.state].filter(Boolean).join(", ");
  const hasPin = p.latitude != null && p.longitude != null;
  const embed = mapsEmbedSrc(p.latitude, p.longitude, hasPin ? undefined : query);
  const open = p.mapsUrl ?? mapsLink(p.latitude, p.longitude) ?? mapsSearchLink([p.schoolName, p.area, p.city, p.state]);
  const directions = hasPin ? `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}` : null;
  return (
    <div className="space-y-3">
      {embed && (
        <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          <iframe title={`Map of ${p.schoolName}`} src={embed} className="h-56 w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          {!hasPin && <span className="absolute left-2 top-2 rounded bg-white/90 px-2 py-0.5 text-[11px] text-amber-700 shadow">Approximate: no pin saved yet</span>}
        </div>
      )}
      <p className="text-sm text-slate-700">{[p.address, p.area, p.city, p.district !== p.city ? p.district : null, p.state, p.pinCode].filter(Boolean).join(", ") || <span className="text-slate-400">No address yet</span>}</p>
      <div className="flex flex-wrap gap-2 text-xs">
        <a href={open} target="_blank" rel="noreferrer" className="btn-secondary px-2.5 py-1 text-xs"><Icon name="pin" className="h-3.5 w-3.5" /> Open in Google Maps</a>
        {directions && <a href={directions} target="_blank" rel="noreferrer" className="btn-secondary px-2.5 py-1 text-xs"><Icon name="map" className="h-3.5 w-3.5" /> Directions</a>}
        {hasPin && <span className="self-center tabular-nums text-slate-500">{p.latitude!.toFixed(5)}, {p.longitude!.toFixed(5)}</span>}
      </div>
    </div>
  );
}

export function PeopleList({ people, empty = "No principal, coordinator or faculty contacts yet." }: { people: Person[]; empty?: string }) {
  if (!people.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {people.map((c, i) => {
        const wa = whatsappLink(c.phone);
        return (
          <li key={i} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="font-medium text-slate-900">{c.name}</span>
                <span className="text-slate-500">· {c.role}{c.department ? ` (${c.department})` : ""}</span>
                {c.decisionMaker && <span className="badge bg-violet-50 text-violet-700 ring-violet-200"><Icon name="star" className="h-3 w-3" /> Decision maker</span>}
              </div>
              <div className="truncate text-xs text-slate-500">{[c.phone, c.email].filter(Boolean).join(" · ") || "No phone or email"}</div>
            </div>
            <div className="flex shrink-0 gap-1">
              {c.phone && <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="btn-ghost px-2 py-1 text-xs" aria-label={`Call ${c.name}`}><Icon name="phone" className="h-3.5 w-3.5" /> Call</a>}
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost px-2 py-1 text-xs" aria-label={`WhatsApp ${c.name}`}><Icon name="chat" className="h-3.5 w-3.5" /> WhatsApp</a>}
              {c.email && <a href={`mailto:${c.email}`} className="btn-ghost px-2 py-1 text-xs" aria-label={`Email ${c.name}`}><Icon name="mail" className="h-3.5 w-3.5" /> Email</a>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
