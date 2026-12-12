import { describe, expect, it } from "vitest";
import { activityError, activityLabel, outcomeError, stageForActivity } from "@/lib/activity";
import { KIND_MEETING, KIND_VISIT, STAGE_FOR } from "@/lib/constants";

const base = { kind: KIND_VISIT, mode: "In-person", purpose: "Follow-up", when: "now" as const, scheduledAt: null, outcome: "Call back later", notes: null };

describe("visit / meeting validation", () => {
  it("accepts a field visit logged now without notes", () => {
    expect(activityError(base)).toBeNull();
  });
  it("needs an outcome when logging now", () => {
    expect(activityError({ ...base, outcome: null })).toMatch(/outcome/i);
  });
  it("needs notes for a meeting logged now", () => {
    expect(activityError({ ...base, kind: KIND_MEETING })).toMatch(/notes/i);
    expect(activityError({ ...base, kind: KIND_MEETING, notes: "Discussed pricing" })).toBeNull();
  });
  it("needs a date to schedule, but no outcome", () => {
    expect(activityError({ ...base, when: "later", outcome: null })).toMatch(/date/i);
    expect(activityError({ ...base, when: "later", outcome: null, scheduledAt: "2026-12-20T10:00" })).toBeNull();
  });
  it("keeps field visits in person", () => {
    expect(activityError({ ...base, mode: "Online" })).toMatch(/in person/i);
    expect(activityError({ ...base, kind: KIND_MEETING, mode: "Online", notes: "x" })).toBeNull();
  });
  it("rejects unknown types and purposes", () => {
    expect(activityError({ ...base, kind: "Party" })).not.toBeNull();
    expect(activityError({ ...base, purpose: "Lunch" })).not.toBeNull();
  });
  it("checks outcomes on completion", () => {
    expect(outcomeError({ kind: KIND_VISIT, outcome: "Other", notes: null })).toBeNull();
    expect(outcomeError({ kind: KIND_VISIT, outcome: "Made up", notes: null })).not.toBeNull();
  });
});

describe("stage moves", () => {
  it("field visits: contact attempted, or connected when someone was met", () => {
    expect(stageForActivity({ kind: KIND_VISIT, status: "Completed", metSomeone: false })).toBe(STAGE_FOR.visit);
    expect(stageForActivity({ kind: KIND_VISIT, status: "Completed", metSomeone: true })).toBe(STAGE_FOR.connected);
  });
  it("scheduling a field visit does not move the stage", () => {
    expect(stageForActivity({ kind: KIND_VISIT, status: "Scheduled", metSomeone: false })).toBeNull();
  });
  it("meetings: scheduled, then completed", () => {
    expect(stageForActivity({ kind: KIND_MEETING, status: "Scheduled", metSomeone: false })).toBe(STAGE_FOR.meetingScheduled);
    expect(stageForActivity({ kind: KIND_MEETING, status: "Completed", metSomeone: false })).toBe(STAGE_FOR.meetingCompleted);
  });
});

describe("labels", () => {
  it("shows the mode only when it is not in person", () => {
    expect(activityLabel({ kind: KIND_VISIT, mode: "In-person" })).toBe("Field visit");
    expect(activityLabel({ kind: KIND_MEETING, mode: "In-person" })).toBe("Meeting");
    expect(activityLabel({ kind: KIND_MEETING, mode: "Online" })).toBe("Meeting · Online");
  });
});
