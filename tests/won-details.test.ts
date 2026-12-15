import { describe, expect, it } from "vitest";
import {
  SCHOOL_GRADES, avgPerStudent, byNepStage, cleanCounts, countRows, parseCounts, signedStats, studentsByRow, studentsByStage,
  suggestedKeys, totalStudents, validateWon, wonSummary,
} from "@/lib/won-details";

describe("won details", () => {
  it("lists Nursery–UKG and grades 1–12 under NEP stages", () => {
    expect(SCHOOL_GRADES).toHaveLength(15);
    expect(SCHOOL_GRADES.find((g) => g.key === "Grade 7")?.group).toBe("Middle");
    expect(SCHOOL_GRADES.find((g) => g.key === "LKG")?.group).toBe("Pre-Primary");
  });

  it("suggests grades from the school's stages and courses from the institute's exams", () => {
    expect(suggestedKeys("School", "Secondary,Senior Secondary", "")).toEqual(["Grade 9", "Grade 10", "Grade 11", "Grade 12"]);
    expect(suggestedKeys("Coaching", "", "NEET,JEE")).toEqual(["JEE", "NEET"]);
    expect(suggestedKeys("School", "", "")).toEqual([]);
  });

  it("cleans counts: whole positive numbers, known keys only", () => {
    expect(cleanCounts({ "Grade 6": "120", "Grade 7": "0", "Grade 8": "-4", Bogus: "9", "Grade 9": "40.6" }, "School")).toEqual({ "Grade 6": 120, "Grade 9": 41 });
    expect(cleanCounts({ JEE: "50", "Grade 6": "10" }, "Coaching")).toEqual({ JEE: 50 });
  });

  it("parses stored JSON safely", () => {
    expect(parseCounts('{"Grade 6":120}')).toEqual({ "Grade 6": 120 });
    expect(parseCounts("not json")).toEqual({});
    expect(parseCounts(null)).toEqual({});
  });

  it("works out totals and average price per student", () => {
    const c = { "Grade 6": 100, "Grade 7": 150, "Grade 9": 50 };
    expect(totalStudents(c)).toBe(300);
    expect(avgPerStudent(450000, 300)).toBe(1500);
    expect(avgPerStudent(0, 300)).toBeNull();
    expect(avgPerStudent(1000, 0)).toBeNull();
    expect(byNepStage(c)).toEqual([
      { key: "Middle", label: "Middle Years (Grades 6–8)", students: 250 },
      { key: "Secondary", label: "Secondary Years (Grades 9–10)", students: 50 },
    ]);
    expect(countRows(c, "School").map((r) => r.label)).toEqual(["Grade 6", "Grade 7", "Grade 9"]);
    expect(wonSummary(300, 450000)).toBe("300 students · ₹1,500 per student");
  });

  it("requires students and a value", () => {
    expect(validateWon({}, 1000)).toMatch(/students/);
    expect(validateWon({ JEE: 10 }, null)).toMatch(/value/);
    expect(validateWon({ JEE: 10 }, 1000)).toBeNull();
  });

  it("aggregates won deals, ignoring deals without student counts in the average", () => {
    const deals = [
      { amount: 300000, studentsSigned: 200, wonStudents: '{"Grade 6":120,"Grade 7":80}', accountType: "School" },
      { amount: 100000, studentsSigned: 50, wonStudents: '{"Grade 6":50}', accountType: "School" },
      { amount: 200000, studentsSigned: 100, wonStudents: '{"JEE":100}', accountType: "Coaching" },
      { amount: 999999, studentsSigned: null, wonStudents: null, accountType: "School" },
    ];
    const s = signedStats(deals);
    expect(s).toMatchObject({ deals: 4, missing: 1, students: 350, avg: Math.round(600000 / 350) });
    expect(studentsByRow(deals, "School")).toEqual([
      { key: "Grade 6", label: "Grade 6", students: 170, deals: 2 },
      { key: "Grade 7", label: "Grade 7", students: 80, deals: 1 },
    ]);
    expect(studentsByRow(deals, "Coaching")[0]).toMatchObject({ key: "JEE", students: 100 });
    expect(studentsByStage(deals)).toEqual([{ key: "Middle", label: "Middle Years (Grades 6–8)", students: 250 }]);
  });
});
