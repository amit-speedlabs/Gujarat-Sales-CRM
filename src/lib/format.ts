export function formatDate(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function formatDateTime(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
  });
}

export function formatINR(n: number | null | undefined) {
  if (n === null || n === undefined) return "";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

export function str(v: FormDataEntryValue | null): string | null {
  if (v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

export function num(v: FormDataEntryValue | null): number | null {
  const s = str(v);
  if (s === null) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

// ---- Date ranges (business runs on IST) ----
const IST_MS = 330 * 60 * 1000;

export function istDateString(d = new Date()): string {
  return new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
}

export function startOfIstDay(date: string): Date {
  return new Date(`${date}T00:00:00+05:30`);
}

export function endOfIstDay(date: string): Date {
  return new Date(`${date}T23:59:59.999+05:30`);
}

export type RangePreset = "today" | "week" | "month";

/** Resolve ?from=&to= (yyyy-mm-dd, IST) with a default preset. */
export function resolveRange(params: { from?: string; to?: string }, preset: RangePreset = "month") {
  const valid = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const today = istDateString();
  let from = valid(params.from) ? params.from! : today;
  const to = valid(params.to) ? params.to! : today;
  if (!valid(params.from)) {
    if (preset === "week") from = istDateString(new Date(Date.now() - 6 * 864e5));
    if (preset === "month") from = `${today.slice(0, 8)}01`;
  }
  return { from, to, start: startOfIstDay(from), end: endOfIstDay(to) };
}

export function formatTime(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export function mapsLink(lat?: number | null, lng?: number | null) {
  return lat != null && lng != null ? `https://www.google.com/maps?q=${lat},${lng}` : null;
}
