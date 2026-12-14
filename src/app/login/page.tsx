"use client";

import Image from "next/image";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "@/server/auth-actions";

function NextField() {
  const next = useSearchParams().get("next");
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-brand-900 to-brand-700 px-4">
      <form action={action} className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6">
          <Image src="/brand/stemlearn-logo.png" alt="STEMLearn.AI" width={800} height={406} priority className="mx-auto mb-5 h-auto w-48" />
          <h1 className="text-lg font-semibold">Sign in to Sales CRM</h1>
          <p className="mt-1 text-sm text-slate-500">Use your work email and password.</p>
        </div>
        <Suspense fallback={null}><NextField /></Suspense>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="username" className="input mb-4" />
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input mb-4" />
        {state?.error && <p className="mb-4 text-sm text-rose-600">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
