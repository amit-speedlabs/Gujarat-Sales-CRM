import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { assignableUserIds, canEditProspect, canViewProspect } from "@/lib/scope";
import type { ScopeUser } from "@/lib/scope";

export async function getMasterData() {
  const [stages, sources, channels, programmes] = await Promise.all([
    prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.leadSource.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.channel.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.programme.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
  ]);
  return { stages, sources, channels, programmes };
}

export async function getAssignableUsers(scopeUser: ScopeUser, teamIds: string[]) {
  const all = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, role: true, managerId: true },
    orderBy: { name: "asc" },
  });
  const allowed = new Set(assignableUserIds(scopeUser, teamIds, all.map((u) => u.id)));
  return all.filter((u) => allowed.has(u.id));
}

export async function getProspectForView(id: string) {
  const { user, scopeUser, teamIds } = await getScope();
  const prospect = await prisma.prospect.findUnique({
    where: { id },
    include: {
      stage: true,
      leadSource: true,
      channel: true,
      assignedTo: { select: { id: true, name: true } },
      reportingManager: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      mergedInto: { select: { id: true, crmId: true, schoolName: true } },
      programmes: { include: { programme: true } },
      contacts: { orderBy: { createdAt: "asc" } },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: { fromStage: true, toStage: true, changedBy: { select: { name: true } } },
      },
      visits: { orderBy: { visitDate: "desc" }, include: { user: { select: { name: true } }, _count: { select: { attachments: true } } } },
      meetings: { orderBy: { scheduledAt: "desc" }, include: { owner: { select: { name: true } } } },
      opportunities: { orderBy: { createdAt: "desc" }, include: { owner: { select: { name: true } } } },
      attachments: { orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { name: true } } } },
      followUps: { orderBy: { dueAt: "asc" }, include: { assignedTo: { select: { name: true } } } },
    },
  });
  if (!prospect || !canViewProspect(scopeUser, teamIds, prospect)) notFound();
  return { prospect, user, scopeUser, teamIds, canEdit: canEditProspect(scopeUser, teamIds, prospect) };
}

/** Every active user, for the reporting-manager picker. */
export function getManagerOptions() {
  return prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, managerId: true }, orderBy: { name: "asc" } });
}

/** Active schools the user can work on, for pickers. */
export async function getSchoolOptions(scopeUser: ScopeUser, teamIds: string[]) {
  const { prospectScopeWhere } = await import("@/lib/scope");
  const rows = await prisma.prospect.findMany({
    where: { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }] },
    select: { id: true, schoolName: true, city: true, crmId: true },
    orderBy: { schoolName: "asc" },
  });
  return rows.map((r) => ({ id: r.id, label: `${r.schoolName}${r.city ? ` (${r.city})` : ""} · ${r.crmId}` }));
}

/** Load a prospect the current user may edit, or null. */
export async function getEditableProspect(prospectId: string) {
  const { canEditProspect } = await import("@/lib/scope");
  const scope = await getScope();
  const p = await prisma.prospect.findUnique({ where: { id: prospectId } });
  if (!p || !p.isActive || !canEditProspect(scope.scopeUser, scope.teamIds, p)) return null;
  return { ...scope, prospect: p };
}

/** People whose activity the viewer can filter by. */
export async function getVisibleOwners(scopeUser: ScopeUser, teamIds: string[]) {
  const { can } = await import("@/lib/roles");
  return prisma.user.findMany({
    where: can(scopeUser.role, "prospects.viewAll") ? {} : { id: { in: teamIds } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
