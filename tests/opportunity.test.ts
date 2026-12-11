import { describe, expect, it } from "vitest";
import { academicYear, approvalNeeded, lineAmount, stageNeedsApproval, stageProbability, totalAmount } from "@/lib/opportunity";

describe("opportunity values", () => {
  it("multiplies students by price when both are given", () => {
    expect(lineAmount({ programmeId: "p", students: 600, pricePerUnit: 1500 })).toBe(900000);
  });
  it("falls back to the typed amount", () => {
    expect(lineAmount({ programmeId: "p", amount: 250000 })).toBe(250000);
    expect(lineAmount({ programmeId: "p", amount: -5 })).toBe(0);
  });
  it("totals programme lines", () => {
    expect(totalAmount([{ programmeId: "a", students: 10, pricePerUnit: 100 }, { programmeId: "b", amount: 500 }])).toBe(1500);
  });
});

describe("approvals", () => {
  it("requires approval at or above the threshold", () => {
    expect(approvalNeeded(500000, 500000)).toBe(true);
    expect(approvalNeeded(499999, 500000)).toBe(false);
    expect(approvalNeeded(10_000_000, 0)).toBe(false); // 0 turns approvals off
  });
  it("gates only commitment and won", () => {
    expect(stageNeedsApproval("Verbal Commitment")).toBe(true);
    expect(stageNeedsApproval("Won")).toBe(true);
    expect(stageNeedsApproval("Negotiation")).toBe(false);
    expect(stageNeedsApproval("Lost")).toBe(false);
  });
  it("maps stages to probabilities", () => {
    expect(stageProbability("Qualification")).toBe(10);
    expect(stageProbability("Won")).toBe(100);
    expect(stageProbability("Lost")).toBe(0);
  });
  it("labels the Indian academic year", () => {
    expect(academicYear(new Date("2026-12-01"))).toBe("2026-27");
    expect(academicYear(new Date("2027-02-15"))).toBe("2026-27");
    expect(academicYear(new Date("2027-04-01"))).toBe("2027-28");
  });
});
