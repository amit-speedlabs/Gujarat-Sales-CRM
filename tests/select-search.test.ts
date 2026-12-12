import { describe, expect, it } from "vitest";
import { filterOptions, normalize } from "@/lib/select-search";

const opts = [
  { value: "1", label: "Delhi Public School (DPS), Surat" },
  { value: "2", label: "Udgam School, Ahmedabad" },
  { value: "3", label: "Surat International School" },
  { value: "4", label: "Ahmedābād Montessori" },
];

describe("select search", () => {
  it("normalizes case, accents and spaces", () => {
    expect(normalize("  Ahmedābād   City ")).toBe("ahmedabad city");
  });
  it("returns everything for an empty query", () => {
    expect(filterOptions(opts, "  ")).toEqual(opts);
  });
  it("matches every word in any order", () => {
    expect(filterOptions(opts, "surat dps").map((o) => o.value)).toEqual(["1"]);
  });
  it("ranks prefix matches first, then word starts", () => {
    expect(filterOptions(opts, "surat").map((o) => o.value)).toEqual(["3", "1"]);
    expect(filterOptions(opts, "ahmedabad").map((o) => o.value)).toEqual(["4", "2"]);
  });
  it("finds nothing when a word is missing", () => {
    expect(filterOptions(opts, "rajkot")).toEqual([]);
  });
});
