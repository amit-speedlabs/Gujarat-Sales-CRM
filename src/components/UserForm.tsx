"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { saveUser } from "@/server/user-actions";
import { ROLES } from "@/lib/roles";
import { STATES } from "@/lib/geo";
import { checkEmail, checkPhone } from "@/lib/contact-validation";
import { SearchSelect } from "@/components/SearchSelect";

type U = { id: string; name: string; email: string; phone: string | null; role: string; managerId: string | null; states: string; isActive: boolean };

export function UserForm({ user, managers }: { user?: U; managers: { id: string; name: string; role: string }[] }) {
  const [state, action, pending] = useActionState(saveUser, undefined);
  const states = user?.states.split(",") ?? [];
  // Browser-side checks; the server repeats them. "" means the field was fixed since the server answered.
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  useEffect(() => setClientErrors({}), [state]);
  const errors: Record<string, string> = Object.fromEntries(
    Object.entries({ ...(state?.fieldErrors ?? {}), ...clientErrors }).filter(([, m]) => m),
  );
  const check = (name: "email" | "phone", value: string, tidy?: (v: string) => void) => {
    const r = name === "email" ? checkEmail(value) : checkPhone(value);
    const msg = !r.ok ? r.error : name === "email" && !r.value ? "Email is required" : "";
    if (r.ok && tidy) tidy(r.value ?? "");
    setClientErrors((e) => ({ ...e, [name]: msg }));
    return !msg;
  };
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) =>
    check(e.target.name as "email" | "phone", e.target.value, (v) => { e.target.value = v; });
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const f = e.currentTarget;
    const okEmail = check("email", (f.elements.namedItem("email") as HTMLInputElement).value);
    const okPhone = check("phone", (f.elements.namedItem("phone") as HTMLInputElement).value);
    if (!okEmail || !okPhone) e.preventDefault();
  };
  return (
    <form action={action} onSubmit={onSubmit} noValidate className="card grid max-w-3xl grid-cols-1 gap-4 p-5 sm:grid-cols-2">
      {user && <input type="hidden" name="id" value={user.id} />}
      <div><label className="label">Full name *</label><input name="name" defaultValue={user?.name} className="input" required /></div>
      <div>
        <label className="label" htmlFor="user-email">Email *</label>
        <input id="user-email" name="email" type="email" defaultValue={user?.email} className="input" required placeholder="name@company.com" onBlur={onBlur} />
        {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
      </div>
      <div>
        <label className="label" htmlFor="user-phone">Phone</label>
        <input id="user-phone" name="phone" type="tel" defaultValue={user?.phone ?? ""} className="input" placeholder="10-digit mobile" onBlur={onBlur} />
        {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
      </div>
      <div>
        <label className="label">Role *</label>
        <SearchSelect name="role" defaultValue={user?.role ?? "SALES_EXEC"} className="input">
          {Object.entries(ROLES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </SearchSelect>
      </div>
      <div>
        <label className="label">Reporting manager</label>
        <SearchSelect name="managerId" defaultValue={user?.managerId ?? ""} className="input">
          <option value="">None</option>
          {managers.filter((m) => m.id !== user?.id).map((m) => <option key={m.id} value={m.id}>{m.name} ({ROLES[m.role as keyof typeof ROLES] ?? m.role})</option>)}
        </SearchSelect>
      </div>
      <div>
        <label className="label">{user ? "Reset password" : "Initial password *"}</label>
        <input name="password" type="password" minLength={8} className="input" placeholder={user ? "Leave blank to keep" : "At least 8 characters"} />
      </div>
      <div className="sm:col-span-2">
        <span className="label">States covered (State Heads and RSMs see every school and institute in these states)</span>
        <div className="flex flex-wrap gap-2">
          {STATES.map((s) => (
            <label key={s} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
              <input type="checkbox" name="states" value={s} defaultChecked={states.includes(s)} className="accent-brand-600" />{s}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="isActive" defaultChecked={user?.isActive ?? true} className="accent-brand-600" /> Active (inactive users cannot sign in)
      </label>
      {state?.error && !state.fieldErrors && <p className="text-sm text-rose-600 sm:col-span-2">{state.error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Link href="/team" className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save user"}</button>
      </div>
    </form>
  );
}
