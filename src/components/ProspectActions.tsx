"use client";

import { useActionState, useEffect, useRef } from "react";
import { addFollowUp, changeStatus, reassignProspect, type SimpleState } from "@/server/prospect-actions";
import { FOLLOWUP_TYPES, TASK_PRIORITIES } from "@/lib/constants";
import { SearchSelect } from "@/components/SearchSelect";

type Action = (prev: SimpleState | undefined, fd: FormData) => Promise<SimpleState>;

function useResettingAction(action: Action) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return { state, formAction, pending, ref };
}

function Msg({ state, ok }: { state?: SimpleState; ok: string }) {
  if (state?.error) return <p className="text-xs text-rose-600">{state.error}</p>;
  if (state?.ok) return <p className="text-xs text-emerald-600">{ok}</p>;
  return null;
}

export function StatusChangeForm({ prospectId, currentStageId, stages }: {
  prospectId: string; currentStageId: string; stages: { id: string; name: string }[];
}) {
  const { state, formAction, pending, ref } = useResettingAction(changeStatus);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <input type="hidden" name="prospectId" value={prospectId} />
      <div>
        <label className="label" htmlFor="stageId">New status</label>
        <SearchSelect id="stageId" name="stageId" className="input" defaultValue="" required>
          <option value="" disabled>Select status…</option>
          {stages.filter((s) => s.id !== currentStageId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </SearchSelect>
      </div>
      <div>
        <label className="label" htmlFor="status-remarks">Reason / remarks <span className="text-rose-500">*</span></label>
        <textarea id="status-remarks" name="remarks" rows={2} className="input" required placeholder="Why is the status changing?" />
      </div>
      <Msg state={state} ok="Status updated." />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Updating…" : "Update status"}</button>
    </form>
  );
}

export function ReassignForm({ prospectId, currentId, users }: {
  prospectId: string; currentId: string | null; users: { id: string; name: string }[];
}) {
  const { state, formAction, pending, ref } = useResettingAction(reassignProspect);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <input type="hidden" name="prospectId" value={prospectId} />
      <SearchSelect name="assignedToId" defaultValue={currentId ?? ""} className="input">
        {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </SearchSelect>
      <input name="remarks" placeholder="Reason (optional)" className="input" />
      <Msg state={state} ok="Prospect reassigned." />
      <button className="btn-secondary w-full" disabled={pending}>Reassign</button>
    </form>
  );
}

export function FollowUpForm({ prospectId }: { prospectId: string }) {
  const { state, formAction, pending, ref } = useResettingAction(addFollowUp);
  return (
    <form ref={ref} action={formAction} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <input type="hidden" name="prospectId" value={prospectId} />
      <input name="title" placeholder="What needs to happen?" className="input sm:col-span-2" required />
      <SearchSelect name="type" className="input">{FOLLOWUP_TYPES.map((t) => <option key={t}>{t}</option>)}</SearchSelect>
      <SearchSelect name="priority" className="input" defaultValue="Normal">{TASK_PRIORITIES.map((t) => <option key={t}>{t}</option>)}</SearchSelect>
      <input name="dueAt" type="datetime-local" className="input sm:col-span-2" required />
      <textarea name="notes" rows={2} placeholder="Notes" className="input sm:col-span-2" />
      <div className="flex items-center justify-between gap-2 sm:col-span-2">
        <Msg state={state} ok="Follow-up scheduled." />
        <button className="btn-secondary ml-auto" disabled={pending}>Schedule follow-up</button>
      </div>
    </form>
  );
}
