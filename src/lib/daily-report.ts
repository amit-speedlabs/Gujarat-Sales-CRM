// The "daily report" a salesperson (or their manager) shares on WhatsApp.
// Pure: the shape, the WhatsApp text and small date helpers, so it is unit-tested.
import { KIND_MEETING, KIND_VISIT, KIND_WORKSHOP } from "./constants";

export type ReportActivity = {
  kind: string; // Field visit / Meeting
  mode: string; // In-person / Online / Phone
  purpose: string;
  school: string;
  city: string | null;
  time: string | null; // "11:30 am"
  outcome: string | null;
  notes: string | null;
  nextSteps: string | null;
  photos: number;
};

export type DailyReport = {
  date: string; // yyyy-mm-dd (IST)
  dateLabel: string; // "Sat, 12 Dec 2026"
  repName: string;
  repRole: string;
  done: ReportActivity[];
  /** Planned for the day but not done (still scheduled, or cancelled). */
  missed: { kind: string; school: string; time: string | null; status: string }[];
  newSchools: { school: string; city: string | null }[];
  stageMoves: { school: string; from: string | null; to: string }[];
  newDeals: { name: string; school: string; amount: number; stage: string }[];
  closedDeals: { name: string; school: string; amount: number; won: boolean }[];
  tasksDone: number;
  /** The plan for the next day: visits/meetings and tasks due. */
  tomorrow: { time: string | null; what: string; school: string }[];
  tomorrowLabel: string;
  overdueTasks: number;
};

export function reportTotals(r: DailyReport) {
  return {
    visits: r.done.filter((a) => a.kind === KIND_VISIT).length,
    meetings: r.done.filter((a) => a.kind === KIND_MEETING).length,
    workshops: r.done.filter((a) => a.kind === KIND_WORKSHOP).length,
    schools: new Set(r.done.map((a) => a.school)).size,
    photos: r.done.reduce((s, a) => s + a.photos, 0),
  };
}

/** yyyy-mm-dd plus n days (calendar arithmetic, no time zone involved). */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sat, 12 Dec 2026" (built by hand so server and browser print it the same way). */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function inr(n: number): string {
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
const trim = (n: number) => (Math.round(n * 100) / 100).toString();

/** Cut long notes so the message stays readable (and the wa.me link short enough). */
export function clip(s: string | null | undefined, max = 140): string {
  if (!s) return "";
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

// WhatsApp treats *text* as bold and _text_ as italic; stray markers in notes would break that.
const plain = (s: string) => s.replace(/[*_~`]/g, "");

export function activityHeading(a: Pick<ReportActivity, "kind" | "mode" | "school" | "city">) {
  const how = a.kind !== KIND_VISIT && a.mode && a.mode !== "In-person" ? ` (${a.mode.toLowerCase()})` : "";
  const city = a.city && !a.school.toLowerCase().includes(a.city.toLowerCase()) ? `, ${a.city}` : "";
  return `${a.school}${city} · ${a.kind}${how}`;
}

/** The report as a WhatsApp message (bold headings, one block per visit/meeting). */
export function reportText(r: DailyReport): string {
  const t = reportTotals(r);
  const out: string[] = [];
  out.push(`*Daily Report · ${r.dateLabel}*`);
  out.push(`${plain(r.repName)}${r.repRole ? ` (${r.repRole})` : ""}`);
  out.push("");
  out.push(`🏫 Field visits: *${t.visits}*   🤝 Meetings: *${t.meetings}*`);
  if (t.workshops) out.push(`🤖 Workshops conducted: *${t.workshops}*`);
  out.push(`🆕 New schools / institutes: *${r.newSchools.length}*   📸 Photos: *${t.photos}*`);
  if (r.tasksDone) out.push(`✅ Tasks completed: *${r.tasksDone}*`);

  out.push("");
  out.push(`*${t.workshops ? "Visits, meetings & workshops" : "Visits & meetings"} (${r.done.length})*`);
  if (!r.done.length) out.push("No visits or meetings logged.");
  r.done.forEach((a, i) => {
    out.push(`${i + 1}. ${plain(activityHeading(a))}${a.time ? ` · ${a.time}` : ""}`);
    const bits = [a.purpose, a.outcome].filter(Boolean).join(" → ");
    if (bits) out.push(`   ${plain(bits)}`);
    if (a.notes) out.push(`   📝 ${plain(clip(a.notes))}`);
    if (a.nextSteps) out.push(`   ➡️ ${plain(clip(a.nextSteps, 100))}`);
    if (a.photos) out.push(`   📸 ${a.photos} photo${a.photos === 1 ? "" : "s"}`);
  });

  if (r.missed.length) {
    out.push("");
    out.push(`*Planned but not done (${r.missed.length})*`);
    for (const m of r.missed) out.push(`• ${plain(m.school)} · ${m.kind}${m.status === "Cancelled" ? " (cancelled)" : ""}`);
  }
  if (r.newSchools.length) {
    out.push("");
    out.push(`*New schools / institutes added (${r.newSchools.length})*`);
    for (const s of r.newSchools) out.push(`• ${plain(s.school)}${s.city ? `, ${plain(s.city)}` : ""}`);
  }
  if (r.stageMoves.length) {
    out.push("");
    out.push(`*Stage changes (${r.stageMoves.length})*`);
    for (const m of r.stageMoves) out.push(`• ${plain(m.school)}: ${m.from ? `${m.from} → ` : ""}${m.to}`);
  }
  if (r.newDeals.length || r.closedDeals.length) {
    out.push("");
    out.push("*Opportunities*");
    for (const d of r.newDeals) out.push(`• New: ${plain(d.school)} · ${inr(d.amount)} (${d.stage})`);
    for (const d of r.closedDeals) out.push(`• ${d.won ? "Won 🎉" : "Lost"}: ${plain(d.school)} · ${inr(d.amount)}`);
  }

  out.push("");
  out.push(`*Plan for ${r.tomorrowLabel} (${r.tomorrow.length})*`);
  if (!r.tomorrow.length) out.push("Nothing planned yet.");
  for (const p of r.tomorrow) out.push(`• ${p.time ? `${p.time} · ` : ""}${plain(p.school)} · ${plain(p.what)}`);
  if (r.overdueTasks) out.push(`⚠️ ${r.overdueTasks} overdue task${r.overdueTasks === 1 ? "" : "s"}`);

  return out.join("\n");
}

/** Link that opens WhatsApp (app on phones, WhatsApp Web on computers) with the text filled in. */
export function whatsappLink(text: string, phone?: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
