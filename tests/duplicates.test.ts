import { describe, expect, it } from "vitest";
import { findDuplicates, nameSimilarity, normaliseName, phoneKey } from "@/lib/duplicates";

const existing = [
  { id: "a", schoolName: "Delhi Public School, Surat", city: "Surat", pinCode: "395017", phone: "+91 98250 55555", email: "info@dpssurat.in", affiliationNo: "430123" },
  { id: "b", schoolName: "Udgam School for Children", city: "Ahmedabad", pinCode: "380054", phone: null, email: null, affiliationNo: null },
  { id: "c", schoolName: "Ryan International School", city: "Vadodara", pinCode: "390001", phone: null, email: null, affiliationNo: null },
];

describe("normalisation", () => {
  it("drops punctuation and filler words", () => {
    expect(normaliseName("The Delhi Public School, Surat")).toBe("delhi public surat");
    expect(normaliseName("St. Xavier's Hr. Sec. School")).toBe("st xavier s");
  });
  it("keys phone numbers by last 10 digits", () => {
    expect(phoneKey("+91 98250-55555")).toBe("9825055555");
    expect(phoneKey("098250 55555")).toBe("9825055555");
    expect(phoneKey("123")).toBeNull();
  });
  it("scores similar names", () => {
    expect(nameSimilarity("Udgam School", "Udgam School for Children")).toBeGreaterThan(0.6);
    expect(nameSimilarity("Udgam School", "Navrachana School")).toBeLessThan(0.4);
  });
});

describe("findDuplicates", () => {
  it("flags the same name in the same city as a likely duplicate", () => {
    const [m] = findDuplicates({ schoolName: "DPS Surat - Delhi Public School", city: "Surat" }, existing);
    expect(m?.id).toBe("a");
  });
  it("flags exact name + city strongly", () => {
    const m = findDuplicates({ schoolName: "Delhi Public School Surat", city: "surat" }, existing);
    expect(m[0]).toMatchObject({ id: "a", level: "strong" });
  });
  it("matches on phone even with a different name", () => {
    const m = findDuplicates({ schoolName: "DPS", phone: "9825055555" }, existing);
    expect(m[0]).toMatchObject({ id: "a", level: "possible" });
    expect(m[0].reasons).toContain("Same phone number");
  });
  it("matches on affiliation number or email strongly", () => {
    expect(findDuplicates({ schoolName: "Unknown", affiliationNo: "430123" }, existing)[0]).toMatchObject({ id: "a", level: "strong" });
    expect(findDuplicates({ schoolName: "Unknown", email: "INFO@dpssurat.in" }, existing)[0]?.id).toBe("a");
  });
  it("does not flag an unrelated school", () => {
    expect(findDuplicates({ schoolName: "Navrachana International", city: "Vadodara", pinCode: "390007" }, existing)).toEqual([]);
  });
  it("treats a same-name school in another city as only possible", () => {
    const m = findDuplicates({ schoolName: "Ryan International School", city: "Surat" }, existing);
    expect(m[0]).toMatchObject({ id: "c", level: "possible" });
  });
});
