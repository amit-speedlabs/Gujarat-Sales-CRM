import { describe, expect, it } from "vitest";
import { can, navForRole, ROLE_KEYS } from "@/lib/roles";

const navKeys = (role: string) => navForRole(role).map((n) => n.key);

describe("permissions", () => {
  it("gives Super Admin everything", () => {
    expect(can("SUPER_ADMIN", "users.manage")).toBe(true);
    expect(can("SUPER_ADMIN", "audit.view")).toBe(true);
    expect(can("SUPER_ADMIN", "prospects.merge")).toBe(true);
  });
  it("keeps Management read-only", () => {
    expect(can("MANAGEMENT", "prospects.viewAll")).toBe(true);
    expect(can("MANAGEMENT", "data.export")).toBe(true);
    expect(can("MANAGEMENT", "prospects.create")).toBe(false);
    expect(can("MANAGEMENT", "prospects.edit")).toBe(false);
    expect(can("MANAGEMENT", "prospects.assign")).toBe(false);
  });
  it("lets managers assign but not executives", () => {
    for (const r of ["STATE_HEAD", "RSM", "ASM"]) expect(can(r, "prospects.assign")).toBe(true);
    expect(can("SALES_EXEC", "prospects.assign")).toBe(false);
    expect(can("SALES_EXEC", "prospects.create")).toBe(true);
  });
  it("rejects unknown roles", () => {
    expect(can("HACKER", "prospects.create")).toBe(false);
    expect(navForRole("HACKER")).toEqual([]);
  });
});

describe("navigation", () => {
  it("every role sees the dashboard", () => {
    for (const r of ROLE_KEYS) expect(navKeys(r)[0]).toBe("dashboard");
  });
  it("every role can open the daily report", () => {
    for (const r of ROLE_KEYS) expect(navKeys(r)).toContain("daily-report");
  });
  it("sales executives get field modules only", () => {
    const keys = navKeys("SALES_EXEC");
    expect(keys).toContain("prospects");
    expect(keys).toContain("visits");
    expect(keys).not.toContain("team");
    expect(keys).not.toContain("settings");
    expect(keys).not.toContain("import-export");
    expect(keys).not.toContain("schools");
  });
  it("management sees reports but not My Prospects", () => {
    const keys = navKeys("MANAGEMENT");
    expect(keys).toContain("reports");
    expect(keys).toContain("schools");
    expect(keys).not.toContain("prospects");
    expect(keys).not.toContain("settings");
  });
  it("super admin sees all 13 modules", () => {
    expect(navKeys("SUPER_ADMIN")).toHaveLength(13);
  });
  it("visits and meetings are one tab", () => {
    const nav = navForRole("SALES_EXEC");
    expect(nav.filter((n) => n.href === "/visits")).toHaveLength(1);
    expect(nav.some((n) => n.href === "/meetings")).toBe(false);
  });
  it("everyone sees the Workshops tab", () => {
    for (const r of ["SALES_EXEC", "ASM", "MANAGEMENT", "SUPER_ADMIN"]) expect(navKeys(r)).toContain("workshops");
  });
});
