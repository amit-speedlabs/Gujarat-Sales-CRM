"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";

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
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {state?.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state?.ok && (state.message || successMessage) && <p className="text-sm text-emerald-700">{state.message ?? successMessage}</p>}
      <div className="flex justify-end">
        <button className={submitClassName} disabled={pending}>{pending ? pendingLabel : submitLabel}</button>
      </div>
    </form>
  );
}
