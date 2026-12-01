"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { compressFormImages } from "@/lib/client-image";

export type ActionState = { error?: string; ok?: boolean; message?: string };
type Action = (prev: ActionState | undefined, fd: FormData) => Promise<ActionState>;

/**
 * Small wrapper for server-action forms: keeps inputs on validation errors (no auto reset),
 * shows the error or success message, and optionally resets after success.
 */
export function ActionForm({
  action, children, submitLabel, pendingLabel = "Saving…", successMessage, className = "space-y-3",
  submitClassName = "btn-primary", resetOnSuccess = true, confirm,
}: {
  action: Action; children: React.ReactNode; submitLabel: string; pendingLabel?: string; successMessage?: string;
  className?: string; submitClassName?: string; resetOnSuccess?: boolean; confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const [preparing, setPreparing] = useState(false);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        setPreparing(true);
        const fd = await compressFormImages(new FormData(e.currentTarget));
        setPreparing(false);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {state?.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state?.ok && (state.message || successMessage) && <p className="text-sm text-emerald-700">{state.message ?? successMessage}</p>}
      <div className="flex justify-end">
        <button className={submitClassName} disabled={pending || preparing}>{pending || preparing ? pendingLabel : submitLabel}</button>
      </div>
    </form>
  );
}
