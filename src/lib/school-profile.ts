// School profile vocabulary and pure helpers (size and fee bands, profile completeness,
// Google Maps link parsing). Pure so they can be unit-tested and reused in analytics.
// Coaching institutes share most of this; their own lists live in ./account-type.

import { COACHING_FACILITIES, COACHING_SIZE_BANDS, WORDS, isCoaching } from "./account-type";

/** Boards. "State Board" stays for schools outside Gujarat and for older records. */
export const BOARDS = ["CBSE", "GSEB", "ICSE", "IB", "Cambridge", "NIOS", "State Board", "Other"];
export const BOARD_LABELS: Record<string, string> = {
  GSEB: "GSEB (Gujarat State Board)",
  ICSE: "ICSE / ISC",
  Cambridge: "Cambridge (IGCSE / A Level)",
  "State Board": "Other State Board",
};

export const MEDIUMS = ["English", "Gujarati", "Hindi", "Bilingual (English + Gujarati)", "Other"];

export const FACILITIES = WORDS.School.facilities;
/** Every facility either type can record (used to validate saves and imports). */
export const ALL_FACILITIES = [...new Set([...FACILITIES, ...COACHING_FACILITIES])];

/** Suggested designations for the school's contact people (free text is still allowed). */
export const CONTACT_ROLES = WORDS.School.contactRoles;

// ---- Bands used in analytics ----
export const SIZE_BANDS = [
  { label: "Up to 500", max: 500 },
  { label: "501 – 1,000", max: 1000 },
  { label: "1,001 – 2,000", max: 2000 },
  { label: "2,001 – 3,500", max: 3500 },
  { label: "3,500+", max: Infinity },
];

/** Student-count filter for a size band label (inverse of sizeBand). */
export function sizeBandRange(label: string): { gte?: number; lte?: number } | null {
  for (const bands of [SIZE_BANDS, COACHING_SIZE_BANDS]) {
    const i = bands.findIndex((b) => b.label === label);
    if (i < 0) continue;
    const lower = i === 0 ? 1 : bands[i - 1].max + 1;
    return bands[i].max === Infinity ? { gte: lower } : { gte: lower, lte: bands[i].max };
  }
  return null;
}

export function sizeBand(students: number | null | undefined, accountType?: string | null): string {
  if (students == null || students <= 0) return "Not set";
  return sizeBandsFor(accountType).find((b) => students <= b.max)!.label;
}

/** Coaching institutes are much smaller than schools, so they get their own size bands. */
export function sizeBandsFor(accountType?: string | null) {
  return isCoaching(accountType) ? COACHING_SIZE_BANDS : SIZE_BANDS;
}

/** Annual tuition fee per student, in rupees. */
export const FEE_BANDS = [
  { label: "Up to ₹25k", max: 25000 },
  { label: "₹25k – 50k", max: 50000 },
  { label: "₹50k – 1L", max: 100000 },
  { label: "₹1L – 2L", max: 200000 },
  { label: "₹2L+", max: Infinity },
];

/** Band by the midpoint of the fee range (or whichever end is known). */
export function feeBand(min: number | null | undefined, max: number | null | undefined): string {
  const vals = [min, max].filter((v): v is number => v != null && v > 0);
  if (!vals.length) return "Not set";
  const mid = vals.reduce((a, b) => a + b, 0) / vals.length;
  return FEE_BANDS.find((b) => mid <= b.max)!.label;
}

export function formatFeeRange(min: number | null | undefined, max: number | null | undefined): string {
  const f = (n: number) => (n >= 100000 ? `₹${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L` : `₹${Math.round(n / 1000)}k`);
  if (min && max && min !== max) return `${f(min)} – ${f(max)} / year`;
  if (min || max) return `${f((min || max)!)} / year`;
  return "";
}

export { gradeCoverage } from "./nep-stages";

// ---- Profile completeness ----
export type ProfileFields = {
  category?: string | null; schoolType?: string | null; phone?: string | null; email?: string | null;
  address?: string | null; pinCode?: string | null; city?: string | null; district?: string | null;
  latitude?: number | null; longitude?: number | null; mapsUrl?: string | null;
  studentCount?: number | null; grades?: string | null; affiliationNo?: string | null;
  feeMin?: number | null; feeMax?: number | null; mediumOfInstruction?: string | null;
  principalName?: string | null; principalPhone?: string | null;
  coordinatorName?: string | null; coordinatorPhone?: string | null;
  managementName?: string | null; contactsCount?: number;
  accountType?: string | null; exams?: string | null; deliveryMode?: string | null;
};

/** The fields a salesperson is expected to fill in, with weights that add up to 100. */
export const PROFILE_CHECKS: { key: string; label: string; weight: number; ok: (p: ProfileFields) => boolean }[] = [
  { key: "board", label: "Board", weight: 8, ok: (p) => !!p.category },
  { key: "type", label: "School type", weight: 4, ok: (p) => !!p.schoolType },
  { key: "phone", label: "School phone or email", weight: 6, ok: (p) => !!(p.phone || p.email) },
  { key: "address", label: "Address and PIN", weight: 6, ok: (p) => !!(p.address && p.pinCode) },
  { key: "location", label: "Google location", weight: 10, ok: (p) => (p.latitude != null && p.longitude != null) || !!p.mapsUrl },
  { key: "students", label: "Number of students", weight: 12, ok: (p) => !!p.studentCount },
  { key: "grades", label: "School levels (NEP stages)", weight: 4, ok: (p) => !!p.grades },
  { key: "fee", label: "Fee range", weight: 10, ok: (p) => !!(p.feeMin || p.feeMax) },
  { key: "medium", label: "Medium of instruction", weight: 4, ok: (p) => !!p.mediumOfInstruction },
  { key: "affiliation", label: "Affiliation number", weight: 4, ok: (p) => !!p.affiliationNo },
  { key: "management", label: "Management / trust", weight: 4, ok: (p) => !!p.managementName },
  { key: "principal", label: "Principal name and phone", weight: 14, ok: (p) => !!(p.principalName && p.principalPhone) },
  { key: "coordinator", label: "Coordinator or faculty contact", weight: 14, ok: (p) => !!((p.coordinatorName && p.coordinatorPhone) || (p.contactsCount ?? 0) > 0) },
];

/** Coaching institutes: no board, NEP stages or affiliation; exams and delivery mode instead. */
export const COACHING_PROFILE_CHECKS: typeof PROFILE_CHECKS = [
  { key: "type", label: "Institute type", weight: 6, ok: (p) => !!p.schoolType },
  { key: "phone", label: "Institute phone or email", weight: 6, ok: (p) => !!(p.phone || p.email) },
  { key: "address", label: "Address and PIN", weight: 6, ok: (p) => !!(p.address && p.pinCode) },
  { key: "location", label: "Google location", weight: 10, ok: (p) => (p.latitude != null && p.longitude != null) || !!p.mapsUrl },
  { key: "students", label: "Students enrolled", weight: 12, ok: (p) => !!p.studentCount },
  { key: "exams", label: "Courses / exams offered", weight: 12, ok: (p) => !!p.exams },
  { key: "fee", label: "Fee range", weight: 10, ok: (p) => !!(p.feeMin || p.feeMax) },
  { key: "mode", label: "Teaching mode", weight: 4, ok: (p) => !!p.deliveryMode },
  { key: "medium", label: "Medium of instruction", weight: 4, ok: (p) => !!p.mediumOfInstruction },
  { key: "management", label: "Brand / company", weight: 2, ok: (p) => !!p.managementName },
  { key: "principal", label: "Owner / Director name and phone", weight: 14, ok: (p) => !!(p.principalName && p.principalPhone) },
  { key: "coordinator", label: "Centre head or faculty contact", weight: 14, ok: (p) => !!((p.coordinatorName && p.coordinatorPhone) || (p.contactsCount ?? 0) > 0) },
];

export const profileChecksFor = (accountType?: string | null) => (isCoaching(accountType) ? COACHING_PROFILE_CHECKS : PROFILE_CHECKS);

export function profileCompleteness(p: ProfileFields): { score: number; missing: string[] } {
  let score = 0;
  const missing: string[] = [];
  for (const c of profileChecksFor(p.accountType)) {
    if (c.ok(p)) score += c.weight;
    else missing.push(c.label);
  }
  return { score, missing };
}

export function completenessBand(score: number): string {
  if (score >= 80) return "Complete (80%+)";
  if (score >= 50) return "Partial (50–79%)";
  return "Thin (under 50%)";
}

// ---- Google Maps ----
/**
 * Pull coordinates out of a pasted Google Maps link. Handles the common shapes:
 * `…/@23.03,72.55,17z`, `…!3d23.03!4d72.55`, `?q=23.03,72.55`, `?ll=…`, `?query=…`.
 * Short links (maps.app.goo.gl) carry no coordinates and return null.
 */
export function parseMapsCoordinates(url: string | null | undefined): { lat: number; lng: number } | null {
  if (!url) return null;
  let s = url;
  try { s = decodeURIComponent(url); } catch { /* keep raw */ }
  const num = "(-?\\d{1,3}\\.\\d+)";
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`@${num},${num}`),
    new RegExp(`[?&](?:q|ll|query|center|destination)=${num},\\s*${num}`),
    new RegExp(`^\\s*${num},\\s*${num}\\s*$`),
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

/** Link that searches Google Maps for a school by name and place. */
export function mapsSearchLink(parts: (string | null | undefined)[]): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.filter(Boolean).join(", "))}`;
}

/** Embeddable map (no API key needed) for a coordinate or a search string. */
export function mapsEmbedSrc(lat: number | null | undefined, lng: number | null | undefined, fallbackQuery?: string): string | null {
  if (lat != null && lng != null) return `https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`;
  if (fallbackQuery) return `https://maps.google.com/maps?q=${encodeURIComponent(fallbackQuery)}&z=14&output=embed`;
  return null;
}

/** Digits-only number for wa.me links; assumes India when 10 digits are given. */
export function whatsappLink(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return `https://wa.me/91${d}`;
  if (d.length >= 11) return `https://wa.me/${d}`;
  return null;
}

/** Map free-text board names from imports to the board list. */
export function normaliseBoard(raw: string | null | undefined, state?: string | null): string | null {
  if (!raw) return null;
  const k = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (!k) return null;
  const exact = BOARDS.find((b) => b.toLowerCase().replace(/[^a-z]/g, "") === k);
  if (exact === "State Board") return state === "Gujarat" ? "GSEB" : exact;
  if (exact) return exact;
  if (k.includes("gseb") || k.includes("gujarat")) return "GSEB";
  if (k.includes("cbse")) return "CBSE";
  if (k.includes("icse") || k.includes("isc")) return "ICSE";
  if (k.includes("igcse") || k.includes("cambridge") || k.includes("caie")) return "Cambridge";
  if (k === "ib" || k.includes("baccalaureate")) return "IB";
  if (k.includes("nios")) return "NIOS";
  if (k.includes("state")) return state === "Gujarat" ? "GSEB" : "State Board";
  return "Other";
}
