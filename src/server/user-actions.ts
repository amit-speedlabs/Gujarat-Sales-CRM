"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { isRole } from "@/lib/roles";
import { collectTeamIds } from "@/lib/scope";
import { STATES } from "@/lib/geo";
import { str } from "@/lib/format";

export type UserFormState = { error?: string };

const schema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Enter a valid email"),
  role: z.string().refine(isRole, "Choose a role"),
});

export async function saveUser(_prev: UserFormState | undefined, formData: FormData): Promise<UserFormState> {
  const actor = await requirePermission("users.manage");
  const id = str(formData.get("id"));
  const parsed = schema.safeParse({
    name: str(formData.get("name")) ?? "",
    email: (str(formData.get("email")) ?? "").toLowerCase(),
    role: str(formData.get("role")) ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, role } = parsed.data;
  if (role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") return { error: "Only a Super Admin can grant Super Admin." };

  const managerId = str(formData.get("managerId"));
  if (id && managerId) {
    const all = await prisma.user.findMany({ select: { id: true, managerId: true } });
    if (collectTeamIds(id, all).includes(managerId)) return { error: "A user cannot report to themselves or to someone in their own team." };
  }
  const states = formData.getAll("states").map(String).filter((s) => STATES.includes(s)).join(",");
  const password = str(formData.get("password"));
  if (!id && (!password || password.length < 8)) return { error: "Set an initial password of at least 8 characters." };
  if (password && password.length < 8) return { error: "Password must be at least 8 characters." };

  const clash = await prisma.user.findUnique({ where: { email } });
  if (clash && clash.id !== id) return { error: "Another user already has this email." };

  const data = {
    name, email, role, managerId, states,
    phone: str(formData.get("phone")),
    isActive: formData.get("isActive") === "on",
    // A password set by an admin is temporary: the user must choose their own at next sign-in.
    ...(password ? { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } : {}),
  };
  if (id) {
    if (id === actor.id && !data.isActive) return { error: "You cannot deactivate your own account." };
    const before = await prisma.user.findUnique({ where: { id } });
    await prisma.user.update({ where: { id }, data });
    await audit(prisma, actor.id, "update", "User", id, {
      role: before?.role !== role ? { from: before?.role, to: role } : undefined,
      managerId: before?.managerId !== managerId ? { from: before?.managerId, to: managerId } : undefined,
      isActive: before?.isActive !== data.isActive ? data.isActive : undefined,
      passwordReset: !!password,
    });
  } else {
    const u = await prisma.user.create({ data: { ...data, passwordHash: data.passwordHash! } });
    await audit(prisma, actor.id, "create", "User", u.id, { role, managerId });
  }
  revalidatePath("/team");
  redirect("/team");
}
