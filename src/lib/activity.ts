import { ACTIVITY_KINDS, ACTIVITY_OUTCOMES, ACTIVITY_PURPOSES, KIND_MEETING, KIND_VISIT, KIND_WORKSHOP, MEETING_MODES, STAGE_FOR } from "./constants";

/** Rules for the combined "Visits & Meetings" activity. Pure, so it is unit-tested. */

export const isInPerson = (mode: string | null | undefined) => !mode || mode === "In-person";

/** Short label such as "Field visit", "Meeting · Online". */
export function activityLabel(a: { kind: string; mode: string }) {
  return a.kind === KIND_VISIT || isInPerson(a.mode) ? a.kind : `${a.kind} · ${a.mode}`;
}

/** The sales stage an activity implies (stages only ever move forward), or null. */
export function stageForActivity(a: { kind: string; status: "Scheduled" | "Completed"; metSomeone: boolean }): string | null {
  if (a.kind === KIND_WORKSHOP) return a.status === "Scheduled" ? STAGE_FOR.meetingScheduled : STAGE_FOR.workshopDone;
  if (a.kind === KIND_MEETING) return a.status === "Scheduled" ? STAGE_FOR.meetingScheduled : STAGE_FOR.meetingCompleted;
  if (a.status === "Scheduled") return null;
  return a.metSomeone ? STAGE_FOR.connected : STAGE_FOR.visit;
}

export type ActivityInput = {
  kind: string; mode: string; purpose: string; when: "now" | "later";
  scheduledAt: string | null; outcome: string | null; notes: string | null;
};

/** Returns the first problem with a new activity, or null when it can be saved. */
export function activityError(a: ActivityInput): string | null {
  if (!ACTIVITY_KINDS.includes(a.kind)) return "Choose Field visit or Meeting.";
  if (!MEETING_MODES.includes(a.mode)) return "Choose how it happens: in person, online or phone.";
  if (a.kind === KIND_VISIT && a.mode !== "In-person") return "A field visit is always in person. Choose Meeting for online or phone.";
  if (!ACTIVITY_PURPOSES.includes(a.purpose)) return "Choose the purpose.";
  if (a.when === "later") {
    if (!a.scheduledAt) return "Choose the date and time.";
    return null;
  }
  return outcomeError(a);
}

/** Checks the outcome part (used when logging as done and when completing a scheduled one). */
export function outcomeError(a: { kind: string; outcome: string | null; notes: string | null }): string | null {
  if (!a.outcome || !ACTIVITY_OUTCOMES.includes(a.outcome)) return "Choose the outcome.";
  if (a.kind === KIND_MEETING && !a.notes) return "Add the discussion notes / minutes.";
  return null;
}

/** Prisma filter for completed field visits: what dashboards and reports count as "visits". */
export const FIELD_VISITS_DONE = { kind: KIND_VISIT, status: "Completed" } as const;
/** Prisma filter for meetings that took place. */
export const MEETINGS_HELD = { kind: KIND_MEETING, status: "Completed" } as const;
/** Prisma filter for workshops booked (scheduled or already conducted; cancelled ones excluded). Filter by scheduledAt. */
export const WORKSHOPS_SCHEDULED = { kind: KIND_WORKSHOP, status: { in: ["Scheduled", "Completed"] } };
/** Prisma filter for workshops that took place. Filter by scheduledAt (the workshop date). */
export const WORKSHOPS_HELD = { kind: KIND_WORKSHOP, status: "Completed" } as const;
/** Where an activity's page lives. */
export const activityHref = (a: { id: string; kind: string }) => `${a.kind === KIND_WORKSHOP ? "/workshops" : "/visits"}/${a.id}`;
