import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { UserForm } from "@/components/UserForm";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("users.manage");
  const { id } = await params;
  const [user, managers] = await Promise.all([
    prisma.user.findUnique({ where: { id } }),
    prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
  ]);
  if (!user) notFound();
  return (<><PageHeader title={`Edit ${user.name}`} /><UserForm user={user} managers={managers} /></>);
}
