import { AppShell } from "@/components/Sidebar";
import { PasswordBanner } from "@/components/PasswordBanner";
import { requireUser } from "@/lib/auth";
import { ROLES, can, isRole, navForRole } from "@/lib/roles";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell nav={navForRole(user.role)} userName={user.name} roleLabel={isRole(user.role) ? ROLES[user.role] : user.role} canLogVisit={can(user.role, "prospects.edit")}>
      {user.mustChangePassword && <PasswordBanner />}
      {children}
    </AppShell>
  );
}
