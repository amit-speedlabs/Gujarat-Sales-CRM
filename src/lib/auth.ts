import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";
import { can, type Permission } from "./roles";
import { collectTeamIds, type ScopeUser } from "./scope";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  managerId: string | null;
  states: string[];
  mustChangePassword: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const id = await verifySession(token);
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !user.isActive) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    managerId: user.managerId,
    states: user.states ? user.states.split(",").filter(Boolean) : [],
    mustChangePassword: user.mustChangePassword,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/?denied=1");
  return user;
}

/** The user plus everyone in their reporting line (active or not). */
export const getTeamIds = cache(async (userId: string): Promise<string[]> => {
  const users = await prisma.user.findMany({ select: { id: true, managerId: true } });
  return collectTeamIds(userId, users);
});

export async function getScope(): Promise<{ user: CurrentUser; scopeUser: ScopeUser; teamIds: string[] }> {
  const user = await requireUser();
  const teamIds = await getTeamIds(user.id);
  return { user, scopeUser: { id: user.id, role: user.role, states: user.states }, teamIds };
}
