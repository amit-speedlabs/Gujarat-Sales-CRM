// Robotics & AI workshops run at schools as part of the sales funnel. They are stored as Meeting
// rows with kind "Workshop" (so scheduling, GPS check-in, photos, review and follow-ups are shared
// with visits and meetings) plus the workshop* columns. Pure helpers, unit-tested.
import { MEETING_MODES, WORKSHOP_FEEDBACK, WORKSHOP_FORMATS, WORKSHOP_OUTCOMES, WORKSHOP_TOPICS } from "./constants";

export const PAID = "Paid";
export const FREE_DEMO = "Free demo";

export type WorkshopPlan = { topic: string; format: string; mode: string; fee: number | null; when: "now" | "later"; scheduledAt: string | null };
export type WorkshopResult = { outcome: string | null; students: number | null; teachers: number | null; feedback: string | null; fee: number | null; format: string };

/** First problem with the planning part of a workshop, or null. */
export function workshopPlanError(w: WorkshopPlan): string | null {
  if (!WORKSHOP_TOPICS.includes(w.topic)) return "Choose the workshop topic.";
  if (!WORKSHOP_FORMATS.includes(w.format)) return "Choose whether it is a free demo or a paid workshop.";
  if (!MEETING_MODES.includes(w.mode) || w.mode === "Phone") return "Choose in person or online.";
  if (w.fee != null && w.fee < 0) return "The fee cannot be negative.";
  if (w.when === "later" && !w.scheduledAt) return "Choose the date and time.";
  return null;
}

/** First problem with the result of a workshop that took place, or null. */
export function workshopResultError(r: WorkshopResult): string | null {
  if (!r.outcome || !WORKSHOP_OUTCOMES.includes(r.outcome)) return "Choose the outcome.";
  if (r.students == null || !Number.isInteger(r.students) || r.students < 1) return "Enter how many students attended.";
  if (r.students > 5000) return "Students attended looks too high. Check the number.";
  if (r.teachers != null && (!Number.isInteger(r.teachers) || r.teachers < 0)) return "Teachers attended must be a whole number.";
  if (r.feedback && !WORKSHOP_FEEDBACK.includes(r.feedback)) return "Choose the school's feedback.";
  if (r.format === PAID && (r.fee == null || r.fee <= 0)) return "Enter the fee for a paid workshop.";
  return null;
}

/** "Robotics & AI workshop · Free demo" */
export function workshopTitle(topic: string, format: string) {
  return `${topic} workshop${format ? ` · ${format}` : ""}`;
}

/** Outcomes that count as a good result for the funnel. */
export const POSITIVE_WORKSHOP_OUTCOMES = ["Wants the full programme", "Proposal requested", "Another workshop requested", "Positive - decision pending", "Management meeting agreed"];

type Held = { prospectId: string; completedAt: Date | null; scheduledAt: Date; workshopStudents: number | null; workshopTeachers: number | null; workshopFormat: string | null; workshopFee: number | null; outcome: string | null };
type Opp = { prospectId: string; createdAt: Date; stage: string };

/**
 * Funnel figures for workshops that took place: reach, fee collected, and how many of the
 * schools went on to an opportunity (created on/after their first workshop) or a won deal.
 */
export function workshopSummary(held: Held[], opps: Opp[]) {
  const first = new Map<string, number>();
  for (const w of held) {
    const t = (w.completedAt ?? w.scheduledAt).getTime();
    if (!first.has(w.prospectId) || t < first.get(w.prospectId)!) first.set(w.prospectId, t);
  }
  const withOpp = new Set<string>();
  const won = new Set<string>();
  for (const o of opps) {
    const f = first.get(o.prospectId);
    if (f == null) continue;
    // An opportunity opened the same day as the workshop counts as coming out of it.
    if (o.createdAt.getTime() >= f - 864e5) {
      withOpp.add(o.prospectId);
      if (o.stage === "Won") won.add(o.prospectId);
    }
  }
  const schools = first.size;
  const pct = (n: number) => (schools ? Math.round((n / schools) * 100) : null);
  return {
    workshops: held.length,
    schools,
    students: held.reduce((s, w) => s + (w.workshopStudents ?? 0), 0),
    teachers: held.reduce((s, w) => s + (w.workshopTeachers ?? 0), 0),
    paid: held.filter((w) => w.workshopFormat === PAID).length,
    free: held.filter((w) => w.workshopFormat !== PAID).length,
    feeCollected: held.reduce((s, w) => s + (w.workshopFormat === PAID ? w.workshopFee ?? 0 : 0), 0),
    positive: held.filter((w) => w.outcome && POSITIVE_WORKSHOP_OUTCOMES.includes(w.outcome)).length,
    schoolsWithOpp: withOpp.size,
    schoolsWon: won.size,
    oppRate: pct(withOpp.size),
    winRate: pct(won.size),
  };
}

/**
 * Scheduled vs completed for workshops dated in a period. "Scheduled" = every workshop booked for
 * the period that was not cancelled (so it includes the completed ones); "pending" = date passed
 * but no outcome recorded yet.
 */
export function workshopCounts(rows: { status: string; scheduledAt: Date }[], now = new Date()) {
  const completed = rows.filter((r) => r.status === "Completed").length;
  const cancelled = rows.filter((r) => r.status === "Cancelled").length;
  const open = rows.filter((r) => r.status === "Scheduled");
  const upcoming = open.filter((r) => r.scheduledAt >= now).length;
  const scheduled = completed + open.length;
  return {
    scheduled, completed, cancelled, upcoming, pending: open.length - upcoming,
    completionRate: scheduled ? Math.round((completed / scheduled) * 100) : null,
  };
}

/**
 * Last day (yyyy-mm-dd) to count "workshops scheduled" up to. When a period ends today (the usual
 * "this month" view), workshops booked for the rest of that month count too; otherwise the period's own end.
 */
export function scheduledUntil(to: string, today: string): string {
  if (to !== today) return to;
  const [y, m] = to.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${to.slice(0, 8)}${String(last).padStart(2, "0")}`;
}
