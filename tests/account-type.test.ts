import { describe, expect, it } from "vitest";
import { accountTypeOf, examWhere, formatExams, normaliseAccountType, parseExams, toExams, typeParam, WORDS } from "@/lib/account-type";
import { COACHING_PROFILE_CHECKS, PROFILE_CHECKS, profileCompleteness, sizeBand, sizeBandRange } from "@/lib/school-profile";

describe("account type", () => {
  it("defaults unknown values to School", () => {
    expect(accountTypeOf(undefined)).toBe("School");
    expect(accountTypeOf("")).toBe("School");
    expect(accountTypeOf("Coaching")).toBe("Coaching");
  });

  it("reads free text from imports", () => {
    expect(normaliseAccountType("School")).toBe("School");
    expect(normaliseAccountType("Coaching institute")).toBe("Coaching");
    expect(normaliseAccountType("coaching centre")).toBe("Coaching");
    expect(normaliseAccountType("Tuition classes")).toBe("Coaching");
    expect(normaliseAccountType("")).toBeNull();
    expect(normaliseAccountType("hospital")).toBeNull();
  });

  it("only accepts exact filter values", () => {
    expect(typeParam("Coaching")).toBe("Coaching");
    expect(typeParam("coaching")).toBeUndefined();
    expect(typeParam(undefined)).toBeUndefined();
  });

  it("has type-specific wording", () => {
    expect(WORDS.School.head).toBe("Principal");
    expect(WORDS.Coaching.head).toBe("Owner / Director");
    expect(WORDS.Coaching.noun).toBe("institute");
  });
});

describe("exams", () => {
  it("parses and orders stored keys", () => {
    expect(parseExams("NEET,JEE,Bogus")).toEqual(["JEE", "NEET"]);
    expect(formatExams("NEET,JEE", " / ")).toBe("JEE / NEET");
  });

  it("maps free text and aliases", () => {
    expect(toExams("IIT-JEE; NEET UG, Foundation / CA")).toEqual({ exams: ["JEE", "NEET", "Foundation", "Commerce"], unknown: [] });
    expect(toExams("NTSE; GPSC; Knitting")).toEqual({ exams: ["Olympiad", "Govt Exams"], unknown: ["Knitting"] });
    expect(toExams(["JEE (Main / Advanced)", "Board exams (Class 10 / 12)"]).exams).toEqual(["JEE", "Boards"]);
  });

  it("filters whole list items", () => {
    expect(examWhere("JEE").OR).toHaveLength(4);
  });
});

describe("coaching profile", () => {
  it("weights add up to 100 for both types", () => {
    expect(PROFILE_CHECKS.reduce((a, c) => a + c.weight, 0)).toBe(100);
    expect(COACHING_PROFILE_CHECKS.reduce((a, c) => a + c.weight, 0)).toBe(100);
  });

  it("does not ask coaching institutes for a board or NEP stages", () => {
    const { missing } = profileCompleteness({ accountType: "Coaching" });
    expect(missing).not.toContain("Board");
    expect(missing).toContain("Courses / exams offered");
    const school = profileCompleteness({});
    expect(school.missing).toContain("Board");
    expect(school.missing).not.toContain("Courses / exams offered");
  });

  it("uses smaller size bands for coaching", () => {
    expect(sizeBand(250)).toBe("Up to 500");
    expect(sizeBand(250, "Coaching")).toBe("101 – 300");
    expect(sizeBandRange("101 – 300")).toEqual({ gte: 101, lte: 300 });
    expect(sizeBandRange("501 – 1,000")).toEqual({ gte: 501, lte: 1000 });
  });
});
