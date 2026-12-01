import { AppShell } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { ROLES, isRole, navForRole } from "@/lib/roles";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell nav={navForRole(user.role)} userName={user.name} roleLabel={isRole(user.role) ? ROLES[user.role] : user.role}>
      {children}
    </AppShell>
  );
}
