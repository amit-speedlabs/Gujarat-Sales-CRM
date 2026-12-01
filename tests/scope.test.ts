import { describe, expect, it } from "vitest";
import { assignableUserIds, canEditProspect, canViewProspect, collectTeamIds, prospectScopeWhere } from "@/lib/scope";

const users = [
  { id: "head", managerId: null },
  { id: "asm1", managerId: "head" },
  { id: "asm2", managerId: "head" },
  { id: "ex1", managerId: "asm1" },
  { id: "ex2", managerId: "asm1" },
  { id: "ex3", managerId: "asm2" },
  { id: "other", managerId: null },
];

const prospect = (assignedToId: string | null, state = "Gujarat", createdById = "x") =>
  ({ assignedToId, createdById, reportingManagerId: null, state });

describe("collectTeamIds", () => {
  it("walks the whole reporting tree", () => {
    expect(collectTeamIds("head", users).sort()).toEqual(["asm1", "asm2", "ex1", "ex2", "ex3", "head"]);
    expect(collectTeamIds("asm1", users).sort()).toEqual(["asm1", "ex1", "ex2"]);
    expect(collectTeamIds("ex1", users)).toEqual(["ex1"]);
  });
  it("survives cycles", () => {
    const cyc = [{ id: "a", managerId: "b" }, { id: "b", managerId: "a" }];
    expect(collectTeamIds("a", cyc).sort()).toEqual(["a", "b"]);
  });
});

describe("prospect visibility", () => {
  const exec = { id: "ex1", role: "SALES_EXEC", states: [] };
  const asm = { id: "asm1", role: "ASM", states: [] };
  const head = { id: "head", role: "STATE_HEAD", states: ["Gujarat"] };
  const mgmt = { id: "m", role: "MANAGEMENT", states: [] };

  it("executives see only their own prospects", () => {
    const t = collectTeamIds("ex1", users);
    expect(canViewProspect(exec, t, prospect("ex1"))).toBe(true);
    expect(canViewProspect(exec, t, prospect("ex2"))).toBe(false);
    expect(canViewProspect(exec, t, prospect("ex3"))).toBe(false);
    expect(canViewProspect(exec, t, prospect("ex2", "Gujarat", "ex1"))).toBe(true); // they created it
  });
  it("ASMs see their team but not other teams", () => {
    const t = collectTeamIds("asm1", users);
    expect(canViewProspect(asm, t, prospect("ex2"))).toBe(true);
    expect(canViewProspect(asm, t, prospect("ex3"))).toBe(false);
  });
  it("state heads see their state even when unassigned", () => {
    const t = collectTeamIds("head", users);
    expect(canViewProspect(head, t, prospect(null, "Gujarat"))).toBe(true);
    expect(canViewProspect(head, t, prospect("other", "Maharashtra"))).toBe(false);
  });
  it("management sees all but edits nothing", () => {
    expect(canViewProspect(mgmt, ["m"], prospect("other", "Rajasthan"))).toBe(true);
    expect(canEditProspect(mgmt, ["m"], prospect("other"))).toBe(false);
    expect(prospectScopeWhere(mgmt, ["m"])).toEqual({});
  });
  it("assignment stays within the team", () => {
    const all = users.map((u) => u.id);
    expect(assignableUserIds(exec, ["ex1"], all)).toEqual(["ex1"]);
    expect(assignableUserIds(asm, collectTeamIds("asm1", users), all).sort()).toEqual(["asm1", "ex1", "ex2"]);
    expect(assignableUserIds({ id: "ops", role: "SALES_OPS", states: [] }, ["ops"], all)).toEqual(all);
  });
});

import { activityScopeWhere } from "@/lib/scope";
import { can } from "@/lib/roles";

describe("activity scope", () => {
  it("is unrestricted for organisation-wide roles", () => {
    expect(activityScopeWhere({ id: "m", role: "MANAGEMENT", states: [] }, ["m"], "userId")).toEqual({});
  });
  it("covers the team's own activity and visible schools", () => {
    const w = activityScopeWhere({ id: "asm1", role: "ASM", states: [] }, ["asm1", "ex1"], "ownerId");
    expect(w.OR?.[0]).toEqual({ ownerId: { in: ["asm1", "ex1"] } });
    expect(w.OR?.[1]).toHaveProperty("prospect");
  });
  it("only regional managers approve deals; management stays read-only", () => {
    expect(can("STATE_HEAD", "opportunities.approve")).toBe(true);
    expect(can("ASM", "opportunities.approve")).toBe(false);
    expect(can("SALES_EXEC", "opportunities.approve")).toBe(false);
    expect(can("MANAGEMENT", "opportunities.approve")).toBe(false);
    expect(can("ASM", "meetings.review")).toBe(true);
  });
});
