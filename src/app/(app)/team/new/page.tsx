import { PageHeader } from "@/components/ui";
import { UserForm } from "@/components/UserForm";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function NewUserPage() {
  await requirePermission("users.manage");
  const managers = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
  return (<><PageHeader title="Add user" /><UserForm managers={managers} /></>);
}
