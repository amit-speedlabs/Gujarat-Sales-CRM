import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/visits/new?kind=meeting")).toBe("/visits/new?kind=meeting");
    expect(safeNext("/prospects/abc")).toBe("/prospects/abc");
  });
  it("falls back to the dashboard for anything else", () => {
    for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "/login", "visits"]) expect(safeNext(bad)).toBe("/");
  });
});
