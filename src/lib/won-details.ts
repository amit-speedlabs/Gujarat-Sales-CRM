// What was actually signed when a deal is Won: students per grade (schools) or per course
// (coaching institutes), the signed deal value and the average price per student.
// Stored on Opportunity: wonStudents (JSON object key → count), studentsSigned (total) and
// signedValue. Pure helpers so they can be unit-tested and used on server and client.

import { NEP_STAGES, parseStages } from "./nep-stages";
import { EXAMS, parseExams, isCoaching } from "./account-type";

export type WonRow = { key: string; label: string; group?: string };

/** School grades, grouped under their NEP stage. Pre-primary is split into its three classes. */
export const SCHOOL_GRADES: WonRow[] = [
  { key: "Nursery", label: "Nursery", group: "Pre-Primary" },
  { key: "LKG", label: "LKG", group: "Pre-Primary" },
  { key: "UKG", label: "UKG", group: "Pre-Primary" },
  ...Array.from({ length: 12 }, (_, i) => {
    const g = i + 1;
    return { key: `Grade ${g}`, label: `Grade ${g}`, group: NEP_STAGES.find((s) => s.grades.includes(g))!.key };
  }),
];

/** Coaching courses / batches use the same exam list as the institute profile. */
export const COACHING_COURSES: WonRow[] = EXAMS.map((e) => ({ key: e.key, label: e.label }));

export function wonRowsFor(accountType: string | null | undefined): WonRow[] {
  return isCoaching(accountType) ? COACHING_COURSES : SCHOOL_GRADES;
}

/**
 * Rows to show first on the form: the grades in the school's NEP stages, or the institute's courses.
 * Empty when the profile does not say (then the form shows every row).
 */
export function suggestedKeys(accountType: string | null | undefined, grades: string | null | undefined, exams: string | null | undefined): string[] {
  if (isCoaching(accountType)) return parseExams(exams);
  const stages = new Set(parseStages(grades));
  return SCHOOL_GRADES.filter((r) => r.group && stages.has(r.group)).map((r) => r.key);
}

export type StudentCounts = Record<string, number>;

/** Keep only known rows with whole, positive counts, in list order. */
export function cleanCounts(input: Record<string, unknown> | null | undefined, accountType: string | null | undefined): StudentCounts {
  const out: StudentCounts = {};
  if (!input) return out;
  for (const r of wonRowsFor(accountType)) {
    const n = Math.round(Number(input[r.key]));
    if (Number.isFinite(n) && n > 0) out[r.key] = Math.min(n, 1_000_000);
  }
  return out;
}

/** Stored JSON → counts (never throws). */
export function parseCounts(json: string | null | undefined): StudentCounts {
  if (!json) return {};
  try {
    const v = JSON.parse(json);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: StudentCounts = {};
    for (const [k, n] of Object.entries(v)) if (typeof n === "number" && n > 0) out[k] = n;
    return out;
  } catch {
    return {};
  }
}

export function totalStudents(c: StudentCounts): number {
  return Object.values(c).reduce((a, n) => a + n, 0);
}

/** Signed value ÷ students, rounded to the rupee. Null when either is missing. */
export function avgPerStudent(value: number | null | undefined, students: number | null | undefined): number | null {
  if (!value || !students) return null;
  return Math.round(value / students);
}

/** Label for a stored key ("Grade 6", "JEE" → "JEE (Main / Advanced)"). */
export function rowLabel(key: string, accountType: string | null | undefined): string {
  return wonRowsFor(accountType).find((r) => r.key === key)?.label ?? key;
}

/** Counts in list order with labels, for display. */
export function countRows(c: StudentCounts, accountType: string | null | undefined): { key: string; label: string; students: number }[] {
  const rows = wonRowsFor(accountType);
  const known = rows.filter((r) => c[r.key]).map((r) => ({ key: r.key, label: r.label, students: c[r.key] }));
  const extra = Object.keys(c).filter((k) => !rows.some((r) => r.key === k)).map((k) => ({ key: k, label: k, students: c[k] }));
  return [...known, ...extra];
}

/** School counts rolled up per NEP stage, in stage order (stages with no students left out). */
export function byNepStage(c: StudentCounts): { key: string; label: string; students: number }[] {
  return NEP_STAGES.map((s) => ({
    key: s.key,
    label: `${s.name} (${s.range})`,
    students: SCHOOL_GRADES.filter((r) => r.group === s.key).reduce((a, r) => a + (c[r.key] ?? 0), 0),
  })).filter((r) => r.students > 0);
}

/** Short one-line summary: "420 students · ₹1,200 per student". */
export function wonSummary(students: number | null | undefined, value: number | null | undefined): string | null {
  if (!students) return null;
  const avg = avgPerStudent(value, students);
  return `${students.toLocaleString("en-IN")} students${avg ? ` · ₹${avg.toLocaleString("en-IN")} per student` : ""}`;
}

/** Validate what was typed on the Won form. */
export function validateWon(counts: StudentCounts, value: number | null): string | null {
  if (!totalStudents(counts)) return "Enter the number of students signed for at least one grade or course.";
  if (!value || value <= 0) return "Enter the signed deal value.";
  return null;
}

export type SignedDeal = { amount: number; studentsSigned: number | null; wonStudents: string | null; accountType: string };

/**
 * Totals over won deals. The average uses only deals that have a student count, so a deal won
 * before these fields existed does not drag the per-student price up.
 */
export function signedStats(deals: SignedDeal[]) {
  const counted = deals.filter((d) => d.studentsSigned);
  const students = counted.reduce((a, d) => a + (d.studentsSigned ?? 0), 0);
  const countedValue = counted.reduce((a, d) => a + d.amount, 0);
  return { deals: deals.length, withStudents: counted.length, missing: deals.length - counted.length, students, countedValue, avg: avgPerStudent(countedValue, students) };
}

/** Students summed per grade / course across deals of one account type, in list order. */
export function studentsByRow(deals: SignedDeal[], accountType: string): { key: string; label: string; students: number; deals: number }[] {
  const sum: StudentCounts = {};
  const n: Record<string, number> = {};
  for (const d of deals) {
    if ((isCoaching(d.accountType)) !== isCoaching(accountType)) continue;
    for (const [k, v] of Object.entries(parseCounts(d.wonStudents))) { sum[k] = (sum[k] ?? 0) + v; n[k] = (n[k] ?? 0) + 1; }
  }
  return countRows(sum, accountType).map((r) => ({ ...r, deals: n[r.key] ?? 0 }));
}

/** School students summed per NEP stage across deals. */
export function studentsByStage(deals: SignedDeal[]): { key: string; label: string; students: number }[] {
  const sum: StudentCounts = {};
  for (const d of deals) if (!isCoaching(d.accountType)) for (const [k, v] of Object.entries(parseCounts(d.wonStudents))) sum[k] = (sum[k] ?? 0) + v;
  return byNepStage(sum);
}
