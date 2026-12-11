import { describe, expect, it } from "vitest";
import {
  bucketByMonth, changePct, dealStats, followUpDiscipline, forecastByMonth, funnelReach, lastMonths, nextMonths, segment, stageDurations,
} from "../src/lib/analytics";

const d = (s: string) => new Date(`${s}T06:00:00Z`);

describe("months", () => {
  it("lists past and future months in IST", () => {
    expect(lastMonths(3, d("2026-12-11"))).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(nextMonths(2, d("2026-12-11"))).toEqual(["2026-12", "2027-01"]);
    // 31 Dec 20:00 UTC is already 1 Jan in India
    expect(lastMonths(1, new Date("2026-12-31T20:00:00Z"))).toEqual(["2027-01"]);
  });
  it("buckets items by month", () => {
    const r = bucketByMonth([{ at: d("2026-11-02"), v: 5 }, { at: d("2026-11-20"), v: 2 }, { at: d("2025-01-01"), v: 9 }], (x) => x.at, ["2026-11", "2026-12"], (x) => x.v);
    expect(r.map((x) => x.value)).toEqual([7, 0]);
  });
  it("computes change against the previous period", () => {
    expect(changePct(15, 10)).toBe(50);
    expect(changePct(0, 0)).toBe(0);
    expect(changePct(3, 0)).toBeNull();
  });
});

describe("stageDurations", () => {
  it("averages closed stays and ignores notes", () => {
    const h = [
      { prospectId: "a", fromStageId: null, toStageId: "new", createdAt: d("2026-01-01") },
      { prospectId: "a", fromStageId: "new", toStageId: "new", createdAt: d("2026-01-03") },
      { prospectId: "a", fromStageId: "new", toStageId: "met", createdAt: d("2026-01-11") },
      { prospectId: "b", fromStageId: null, toStageId: "new", createdAt: d("2026-01-01") },
      { prospectId: "b", fromStageId: "new", toStageId: "met", createdAt: d("2026-01-05") },
    ];
    const r = stageDurations(h, d("2026-02-01"));
    expect(r.get("new")).toEqual({ avgDays: 7, n: 2 });
    expect(r.get("met")).toBeUndefined();
    expect(stageDurations(h, d("2026-01-21"), true).get("met")!.avgDays).toBe(13);
  });
});

describe("funnelReach", () => {
  it("counts the furthest stage ever reached", () => {
    const stages = [{ id: "s1", order: 1 }, { id: "s2", order: 2 }, { id: "s3", order: 3 }];
    const current = [{ id: "a", stageId: "s1" }, { id: "b", stageId: "s3" }, { id: "c", stageId: "lost" }];
    const history = [{ prospectId: "c", toStageId: "s2" }, { prospectId: "zz", toStageId: "s3" }];
    const r = funnelReach(history, current, stages);
    expect(r.map((x) => x.reached)).toEqual([3, 2, 1]);
    expect(r[1].fromPrev).toBe(67);
    expect(r[2].fromPrev).toBe(50);
  });
});

it("measures follow-up discipline", () => {
  const now = d("2026-12-10");
  const r = followUpDiscipline([
    { status: "Done", dueAt: d("2026-12-01"), completedAt: d("2026-12-01") },
    { status: "Done", dueAt: d("2026-12-01"), completedAt: d("2026-12-05") },
    { status: "Open", dueAt: d("2026-12-02"), completedAt: null },
    { status: "Open", dueAt: d("2026-12-20"), completedAt: null },
    { status: "Cancelled", dueAt: d("2026-12-02"), completedAt: null },
  ], now);
  expect(r).toMatchObject({ onTime: 1, late: 1, overdue: 1, upcoming: 1, cancelled: 1, onTimeRate: 33 });
});

it("forecasts open pipeline by close month", () => {
  const base = { createdAt: d("2026-10-01"), closedAt: null };
  const { rows, undated } = forecastByMonth([
    { ...base, stage: "Proposal", amount: 100000, probability: 50, expectedCloseDate: d("2026-11-15") },
    { ...base, stage: "Negotiation", amount: 200000, probability: 70, expectedCloseDate: d("2027-01-10") },
    { ...base, stage: "Won", amount: 999999, probability: 100, expectedCloseDate: d("2026-12-10") },
    { ...base, stage: "Proposal", amount: 50000, probability: 50, expectedCloseDate: null },
  ], ["2026-12", "2027-01"], ["Proposal", "Negotiation"]);
  expect(rows[0]).toMatchObject({ count: 1, total: 100000, weighted: 50000 });
  expect(rows[1]).toMatchObject({ count: 1, weighted: 140000 });
  expect(undated.total).toBe(50000);
});

it("summarises closed deals", () => {
  const r = dealStats([
    { stage: "Won", amount: 300000, probability: 100, expectedCloseDate: null, createdAt: d("2026-10-01"), closedAt: d("2026-10-31") },
    { stage: "Won", amount: 100000, probability: 100, expectedCloseDate: null, createdAt: d("2026-10-01"), closedAt: d("2026-10-11") },
    { stage: "Lost", amount: 50000, probability: 0, expectedCloseDate: null, createdAt: d("2026-10-01"), closedAt: d("2026-10-11") },
  ]);
  expect(r).toMatchObject({ won: 2, lost: 1, wonValue: 400000, winRate: 67, avgDeal: 200000, avgCycleDays: 20 });
});

it("segments schools in a fixed order with Not set last", () => {
  const rows = segment(
    [{ b: "Up to 500", s: 300, w: true }, { b: "Not set", s: 0, w: false }, { b: "3,500+", s: 4000, w: false }, { b: "Up to 500", s: 200, w: false }],
    (x) => x.b, (x) => x.w, (x) => x.s, () => 0, ["Up to 500", "3,500+"],
  );
  expect(rows.map((r) => r.label)).toEqual(["Up to 500", "3,500+", "Not set"]);
  expect(rows[0]).toMatchObject({ schools: 2, won: 1, students: 500, wonStudents: 300 });
});
