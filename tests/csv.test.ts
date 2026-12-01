import { describe, expect, it } from "vitest";
import { csvCell, parseCsv, toCsv } from "@/lib/csv";
import { mapHeaders } from "@/lib/import-map";

describe("csv", () => {
  it("parses quotes, commas, newlines and BOM", () => {
    const rows = parseCsv('﻿Name,Notes\r\n"Sharma, R.","Line 1\nLine ""2"""\r\n\r\nB,C');
    expect(rows).toEqual([["Name", "Notes"], ["Sharma, R.", 'Line 1\nLine "2"'], ["B", "C"]]);
  });
  it("round-trips through toCsv", () => {
    const csv = toCsv([{ a: 'x,"y"', b: 2 }], [["A", (r) => r.a], ["B", (r) => r.b]]);
    expect(parseCsv(csv)).toEqual([["A", "B"], ['x,"y"', "2"]]);
  });
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+91 98250")).toBe("'+91 98250");
  });
});

describe("import header mapping", () => {
  it("matches headers loosely and reports unknown ones", () => {
    const { map, unknown } = mapHeaders(["School Name", "PIN Code", "Assigned To Email", "Lead-Source", "Favourite colour"]);
    expect(map).toMatchObject({ schoolName: 0, pinCode: 1, assignedToEmail: 2, leadSource: 3 });
    expect(unknown).toEqual(["Favourite colour"]);
  });
  it("accepts this CRM's own export headers", () => {
    const { map } = mapHeaders(["CRM ID", "School Name", "Principal Phone", "Programmes", "Estimated Potential"]);
    expect(map.schoolName).toBe(1);
    expect(map.principalPhone).toBe(2);
    expect(map.programmes).toBe(3);
    expect(map.estimatedPotential).toBe(4);
  });
});
