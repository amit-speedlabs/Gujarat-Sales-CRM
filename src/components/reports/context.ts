import type { Prisma } from "@prisma/client";
import type { ScopeUser } from "@/lib/scope";
import { activityScopeWhere, prospectScopeWhere } from "@/lib/scope";

export type ReportContext = {
  scopeUser: ScopeUser;
  teamIds: string[];
  range: { from: string; to: string; start: Date; end: Date };
  canExport: boolean;
  dl: (entity: string) => string;
};

/** Scope filters shared by every analytics tab, so each role sees only its own data. */
export function scopes(ctx: ReportContext) {
  const { scopeUser: su, teamIds } = ctx;
  return {
    prospects: { AND: [prospectScopeWhere(su, teamIds), { isActive: true }] } as Prisma.ProspectWhereInput,
    visits: activityScopeWhere(su, teamIds, "userId") as Prisma.VisitWhereInput,
    meetings: activityScopeWhere(su, teamIds, "ownerId") as Prisma.MeetingWhereInput,
    opps: activityScopeWhere(su, teamIds, "ownerId") as Prisma.OpportunityWhereInput,
    tasks: activityScopeWhere(su, teamIds, "assignedToId") as Prisma.FollowUpWhereInput,
  };
}

export const compactINR = (n: number) => {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)} L`;
  if (n >= 1e3) return `₹${Math.round(n / 1e3)}k`;
  return `₹${Math.round(n)}`;
};
