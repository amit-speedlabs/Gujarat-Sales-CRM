// Data-scope rules: which prospects a user may see and change.
// Pure functions so they can be unit-tested without a database.
import type { Prisma } from "@prisma/client";
import { can } from "./roles";

export type ScopeUser = { id: string; role: string; states: string[] };
export type ScopeProspect = {
  assignedToId: string | null;
  createdById: string;
  reportingManagerId: string | null;
  state: string | null;
};

/** Breadth-first walk of the reporting tree: the user plus everyone below them. */
export function collectTeamIds(
  rootId: string,
  users: { id: string; managerId: string | null }[],
): string[] {
  const byManager = new Map<string, string[]>();
  for (const u of users) {
    if (!u.managerId) continue;
    const list = byManager.get(u.managerId) ?? [];
    list.push(u.id);
    byManager.set(u.managerId, list);
  }
  const seen = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const child of byManager.get(id) ?? []) {
      if (!seen.has(child)) {
        seen.add(child);
        queue.push(child);
      }
    }
  }
  return [...seen];
}

/** Prisma `where` fragment restricting prospects to what the user can see. */
export function prospectScopeWhere(user: ScopeUser, teamIds: string[]): Prisma.ProspectWhereInput {
  if (can(user.role, "prospects.viewAll")) return {};
  const or: Prisma.ProspectWhereInput[] = [
    { assignedToId: { in: teamIds } },
    { reportingManagerId: { in: teamIds } },
    { createdById: user.id },
  ];
  if (can(user.role, "prospects.viewRegion") && user.states.length) {
    or.push({ state: { in: user.states } });
  }
  return { OR: or };
}

export function canViewProspect(user: ScopeUser, teamIds: string[], p: ScopeProspect): boolean {
  if (can(user.role, "prospects.viewAll")) return true;
  if (p.assignedToId && teamIds.includes(p.assignedToId)) return true;
  if (p.reportingManagerId && teamIds.includes(p.reportingManagerId)) return true;
  if (p.createdById === user.id) return true;
  if (can(user.role, "prospects.viewRegion") && p.state && user.states.includes(p.state)) return true;
  return false;
}

export function canEditProspect(user: ScopeUser, teamIds: string[], p: ScopeProspect): boolean {
  if (!can(user.role, "prospects.edit")) return false;
  return canViewProspect(user, teamIds, p);
}

/** Users this person may assign prospects to. */
export function assignableUserIds(user: ScopeUser, teamIds: string[], allUserIds: string[]): string[] {
  if (!can(user.role, "prospects.assign")) return [user.id];
  if (can(user.role, "prospects.viewAll")) return allUserIds;
  return teamIds;
}

/**
 * Activity records (visits, meetings, follow-ups, opportunities) are visible when the
 * person who owns them is in the viewer's team, or the school itself is visible.
 */
export function activityScopeWhere(
  user: ScopeUser,
  teamIds: string[],
  ownerField: "userId" | "ownerId" | "assignedToId",
): { OR?: object[] } {
  if (can(user.role, "prospects.viewAll")) return {};
  return { OR: [{ [ownerField]: { in: teamIds } }, { prospect: prospectScopeWhere(user, teamIds) }] };
}
