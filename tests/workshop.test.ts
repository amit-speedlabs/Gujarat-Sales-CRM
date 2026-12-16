import { describe, expect, it } from "vitest";
import { DEFAULT_STAGES, KIND_WORKSHOP, STAGE_FOR } from "@/lib/constants";
import { activityError, activityHref, stageForActivity } from "@/lib/activity";
import { scheduledUntil, workshopCounts, workshopPlanError, workshopResultError, workshopSummary, workshopTitle } from "@/lib/workshop";

const plan = { topic: "Robotics & AI", format: "Free demo", mode: "In-person", fee: null, when: "later" as const, scheduledAt: "2026-12-20T10:00" };
const result = { outcome: "Proposal requested", students: 120, teachers: 4, feedback: "Excellent", fee: null, format: "Free demo" };

describe("workshop stage", () => {
  it("adds Workshop Done right after Meeting Completed", () => {
    const names = DEFAULT_STAGES.map((s) => s.name);
    expect(names.indexOf("Workshop Done")).toBe(names.indexOf("Meeting Completed") + 1);
    expect(names.indexOf("Workshop Done")).toBeLessThan(names.indexOf("Interested"));
  });
  it("moves scheduled workshops to Meeting Scheduled and conducted ones to Workshop Done", () => {
    expect(stageForActivity({ kind: KIND_WORKSHOP, status: "Scheduled", metSomeone: false })).toBe(STAGE_FOR.meetingScheduled);
    expect(stageForActivity({ kind: KIND_WORKSHOP, status: "Completed", metSomeone: true })).toBe("Workshop Done");
  });
  it("workshops are not created from the visit/meeting form and link to their own page", () => {
    expect(activityError({ kind: KIND_WORKSHOP, mode: "In-person", purpose: "Follow-up", when: "later", scheduledAt: "x", outcome: null, notes: null })).toMatch(/Field visit or Meeting/);
    expect(activityHref({ id: "a1", kind: KIND_WORKSHOP })).toBe("/workshops/a1");
    expect(activityHref({ id: "a1", kind: "Meeting" })).toBe("/visits/a1");
  });
});

describe("workshop validation", () => {
  it("accepts a valid plan and rejects bad ones", () => {
    expect(workshopPlanError(plan)).toBeNull();
    expect(workshopPlanError({ ...plan, topic: "Cooking" })).toMatch(/topic/);
    expect(workshopPlanError({ ...plan, format: "Maybe" })).toMatch(/free demo or a paid/);
    expect(workshopPlanError({ ...plan, mode: "Phone" })).toMatch(/in person or online/);
    expect(workshopPlanError({ ...plan, scheduledAt: null })).toMatch(/date/);
    expect(workshopPlanError({ ...plan, when: "now", scheduledAt: null })).toBeNull();
  });
  it("needs outcome, students, and a fee when paid", () => {
    expect(workshopResultError(result)).toBeNull();
    expect(workshopResultError({ ...result, outcome: null })).toMatch(/outcome/);
    expect(workshopResultError({ ...result, students: null })).toMatch(/students/);
    expect(workshopResultError({ ...result, students: 0 })).toMatch(/students/);
    expect(workshopResultError({ ...result, students: 2.5 })).toMatch(/students/);
    expect(workshopResultError({ ...result, teachers: -1 })).toMatch(/Teachers/);
    expect(workshopResultError({ ...result, format: "Paid", fee: null })).toMatch(/fee/);
    expect(workshopResultError({ ...result, format: "Paid", fee: 15000 })).toBeNull();
  });
  it("titles", () => expect(workshopTitle("Robotics", "Paid")).toBe("Robotics workshop · Paid"));
});

describe("workshop figures", () => {
  const d = (s: string) => new Date(s);
  it("counts scheduled (incl. completed, excl. cancelled), completed, upcoming and pending", () => {
    const now = d("2026-12-16T12:00:00Z");
    const c = workshopCounts([
      { status: "Completed", scheduledAt: d("2026-12-02") },
      { status: "Completed", scheduledAt: d("2026-12-05") },
      { status: "Scheduled", scheduledAt: d("2026-12-10") }, // date passed, no outcome
      { status: "Scheduled", scheduledAt: d("2026-12-20") },
      { status: "Cancelled", scheduledAt: d("2026-12-08") },
    ], now);
    expect(c).toEqual({ scheduled: 4, completed: 2, cancelled: 1, upcoming: 1, pending: 1, completionRate: 50 });
    expect(workshopCounts([]).completionRate).toBeNull();
  });
  it("summarises reach, fees and schools that went on to a deal", () => {
    const w = (prospectId: string, at: string, extra: Partial<{ workshopFormat: string; workshopFee: number; workshopStudents: number; outcome: string }> = {}) => ({
      prospectId, scheduledAt: d(at), completedAt: d(at), workshopStudents: 100, workshopTeachers: 3, workshopFormat: "Free demo", workshopFee: null, outcome: "Proposal requested", ...extra,
    });
    const s = workshopSummary(
      [w("a", "2026-12-01"), w("b", "2026-12-02", { workshopFormat: "Paid", workshopFee: 20000, outcome: "Not interested" }), w("c", "2026-12-03")],
      [
        { prospectId: "a", createdAt: d("2026-12-05"), stage: "Won" },
        { prospectId: "b", createdAt: d("2026-11-01"), stage: "Proposal" }, // before the workshop: not counted
        { prospectId: "c", createdAt: d("2026-12-10"), stage: "Proposal" },
      ],
    );
    expect(s).toMatchObject({ workshops: 3, schools: 3, students: 300, teachers: 9, paid: 1, free: 2, feeCollected: 20000, positive: 2, schoolsWithOpp: 2, schoolsWon: 1, oppRate: 67, winRate: 33 });
  });
});

describe("scheduled window", () => {
  it("extends to month end only when the period ends today", () => {
    expect(scheduledUntil("2026-12-16", "2026-12-16")).toBe("2026-12-31");
    expect(scheduledUntil("2027-02-10", "2027-02-10")).toBe("2027-02-28");
    expect(scheduledUntil("2026-11-30", "2026-12-16")).toBe("2026-11-30");
  });
});
