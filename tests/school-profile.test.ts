import { describe, expect, it } from "vitest";
import {
  feeBand, formatFeeRange, gradeCoverage, normaliseBoard, parseMapsCoordinates, profileCompleteness, sizeBand,
  sizeBandRange, whatsappLink,
} from "../src/lib/school-profile";

describe("parseMapsCoordinates", () => {
  it("reads the @lat,lng form", () => {
    expect(parseMapsCoordinates("https://www.google.com/maps/place/Udgam+School/@23.0396,72.5293,17z/data=x")).toEqual({ lat: 23.0396, lng: 72.5293 });
  });
  it("prefers the exact place pin over the viewport", () => {
    expect(parseMapsCoordinates("https://www.google.com/maps/place/X/@23.0,72.0,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d23.0396!4d72.5293")).toEqual({ lat: 23.0396, lng: 72.5293 });
  });
  it("reads q= and plain coordinates", () => {
    expect(parseMapsCoordinates("https://maps.google.com/?q=21.1702,72.8311")).toEqual({ lat: 21.1702, lng: 72.8311 });
    expect(parseMapsCoordinates("22.3072, 73.1812")).toEqual({ lat: 22.3072, lng: 73.1812 });
  });
  it("returns null for short links and junk", () => {
    expect(parseMapsCoordinates("https://maps.app.goo.gl/abc123")).toBeNull();
    expect(parseMapsCoordinates("")).toBeNull();
    expect(parseMapsCoordinates("@123.5,500.1")).toBeNull();
  });
});

describe("bands", () => {
  it("sizes schools by student count", () => {
    expect(sizeBand(null)).toBe("Not set");
    expect(sizeBand(500)).toBe("Up to 500");
    expect(sizeBand(501)).toBe("501 – 1,000");
    expect(sizeBand(5000)).toBe("3,500+");
  });
  it("turns a size band back into a filter", () => {
    expect(sizeBandRange("501 – 1,000")).toEqual({ gte: 501, lte: 1000 });
    expect(sizeBandRange("3,500+")).toEqual({ gte: 3501 });
    expect(sizeBandRange("nope")).toBeNull();
  });
  it("bands fees by the midpoint", () => {
    expect(feeBand(null, null)).toBe("Not set");
    expect(feeBand(40000, 70000)).toBe("₹50k – 1L");
    expect(feeBand(null, 20000)).toBe("Up to ₹25k");
    expect(feeBand(250000, null)).toBe("₹2L+");
  });
  it("formats fee ranges", () => {
    expect(formatFeeRange(45000, 60000)).toBe("₹45k – ₹60k / year");
    expect(formatFeeRange(150000, null)).toBe("₹1.5L / year");
    expect(formatFeeRange(null, null)).toBe("");
  });
  it("groups grade coverage", () => {
    expect(gradeCoverage("")).toBe("Not set");
    expect(gradeCoverage("Pre-Primary,Foundation,Preparatory")).toBe("Up to Preparatory");
    expect(gradeCoverage("Foundation,Secondary")).toBe("Up to Secondary");
    expect(gradeCoverage("Senior Secondary")).toBe("Up to Senior Secondary");
    expect(gradeCoverage("Pre-Primary")).toBe("Pre-Primary only");
  });
});

describe("profileCompleteness", () => {
  it("scores an empty profile at zero and lists what is missing", () => {
    const r = profileCompleteness({});
    expect(r.score).toBe(0);
    expect(r.missing).toContain("Number of students");
    expect(r.missing).toContain("Principal name and phone");
  });
  it("reaches 100 when everything is filled", () => {
    const r = profileCompleteness({
      category: "CBSE", schoolType: "Private", phone: "1", address: "a", pinCode: "380015", latitude: 23, longitude: 72,
      studentCount: 900, grades: "Foundation", feeMin: 40000, mediumOfInstruction: "English", affiliationNo: "1",
      managementName: "Trust", principalName: "P", principalPhone: "9", contactsCount: 1,
    });
    expect(r.score).toBe(100);
    expect(r.missing).toEqual([]);
  });
  it("accepts a faculty contact in place of the coordinator", () => {
    expect(profileCompleteness({ contactsCount: 2 }).missing).not.toContain("Coordinator or faculty contact");
  });
});

describe("normaliseBoard", () => {
  it("maps common spellings", () => {
    expect(normaliseBoard("cbse")).toBe("CBSE");
    expect(normaliseBoard("Gujarat Board")).toBe("GSEB");
    expect(normaliseBoard("State Board", "Gujarat")).toBe("GSEB");
    expect(normaliseBoard("State Board", "Maharashtra")).toBe("State Board");
    expect(normaliseBoard("IGCSE")).toBe("Cambridge");
    expect(normaliseBoard("ISC")).toBe("ICSE");
    expect(normaliseBoard("Montessori")).toBe("Other");
    expect(normaliseBoard("")).toBeNull();
  });
});

it("builds WhatsApp links for Indian numbers", () => {
  expect(whatsappLink("+91 98250 11111")).toBe("https://wa.me/919825011111");
  expect(whatsappLink("98250 11111")).toBe("https://wa.me/919825011111");
  expect(whatsappLink("123")).toBeNull();
});
