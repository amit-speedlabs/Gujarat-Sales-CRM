import { describe, expect, it } from "vitest";
import { formatStages, parseStages, stageLabel, toStages } from "@/lib/nep-stages";

describe("NEP stages", () => {
  it("labels stages with their grade range", () => {
    expect(stageLabel("Middle")).toBe("Middle Years (Grades 6–8)");
    expect(stageLabel("Pre-Primary")).toBe("Pre-Primary (Nursery–UKG)");
    expect(formatStages("Senior Secondary,Pre-Primary")).toBe("Pre-Primary (Nursery–UKG), Senior Secondary Years (Grades 11–12)");
  });

  it("keeps Secondary and Senior Secondary apart", () => {
    expect(parseStages("Senior Secondary")).toEqual(["Senior Secondary"]);
    expect(toStages("Secondary Years").stages).toEqual(["Secondary"]);
  });

  it("reads names, labels, class names, grades and ranges", () => {
    expect(toStages("LKG; UKG").stages).toEqual(["Pre-Primary"]);
    expect(toStages("Middle Years (Grades 6–8)").stages).toEqual(["Middle"]);
    expect(toStages("Grade 1, Grade 7, 12").stages).toEqual(["Foundation", "Middle", "Senior Secondary"]);
    expect(toStages("1-10").stages).toEqual(["Foundation", "Preparatory", "Middle", "Secondary"]);
    expect(toStages(["Pre-Primary", "Foundation"]).stages).toEqual(["Pre-Primary", "Foundation"]);
  });

  it("reports what it cannot read", () => {
    expect(toStages("Middle; Diploma; 14").unknown).toEqual(["Diploma", "14"]);
  });
});
