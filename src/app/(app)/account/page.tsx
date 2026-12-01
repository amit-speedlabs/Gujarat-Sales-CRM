import Link from "next/link";
import { PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ROLES, isRole } from "@/lib/roles";
import { changePassword } from "@/server/account-actions";

export default async function AccountPage() {
  const me = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: me.id }, include: { manager: { select: { name: true } } } });
  return (
    <>
      <PageHeader title="My account" />
      {user?.mustChangePassword && (
        <div className="mb-4 max-w-xl rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Please set your own password before you continue.
        </div>
      )}
      <div className="grid max-w-3xl grid-cols-1 gap-6 md:grid-cols-2">
        <Section title="Profile">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-slate-500">Name</dt><dd>{user?.name}</dd></div>
            <div><dt className="text-xs text-slate-500">Email</dt><dd>{user?.email}</dd></div>
            <div><dt className="text-xs text-slate-500">Role</dt><dd>{user && isRole(user.role) ? ROLES[user.role] : user?.role}</dd></div>
            <div><dt className="text-xs text-slate-500">Reports to</dt><dd>{user?.manager?.name ?? "—"}</dd></div>
          </dl>
        </Section>
        <Section title="Change password">
          <ActionForm action={changePassword} submitLabel="Change password" successMessage="Password changed.">
            <div><label className="label" htmlFor="current">Current password</label><input id="current" name="current" type="password" autoComplete="current-password" className="input" required /></div>
            <div><label className="label" htmlFor="next">New password</label><input id="next" name="next" type="password" minLength={8} autoComplete="new-password" className="input" required /></div>
            <div><label className="label" htmlFor="confirm">Repeat new password</label><input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" className="input" required /></div>
          </ActionForm>
          {!user?.mustChangePassword && <p className="mt-3 text-xs text-slate-500"><Link href="/" className="text-brand-600 hover:underline">Back to dashboard</Link></p>}
        </Section>
      </div>
    </>
  );
}
