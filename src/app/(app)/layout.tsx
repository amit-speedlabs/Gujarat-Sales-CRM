import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { ROLES, can, isRole, navForRole } from "@/lib/roles";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.mustChangePassword && (await headers()).get("x-pathname") !== "/account") redirect("/account");
  return (
    <AppShell nav={navForRole(user.role)} userName={user.name} roleLabel={isRole(user.role) ? ROLES[user.role] : user.role} canLogVisit={can(user.role, "prospects.edit")}>
      {children}
    </AppShell>
  );
}
