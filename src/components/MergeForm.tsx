"use client";

import { useActionState } from "react";
import { mergeProspects } from "@/server/prospect-actions";

export function MergeForm({ primaryId, duplicateId, duplicateLabel }: { primaryId: string; duplicateId: string; duplicateLabel: string }) {
  const [state, action, pending] = useActionState(mergeProspects, undefined);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input type="hidden" name="primaryId" value={primaryId} />
      <input type="hidden" name="duplicateId" value={duplicateId} />
      <button className="btn-danger" disabled={pending}>{pending ? "Merging…" : `Merge ${duplicateLabel} into this record`}</button>
      {state?.error && <span className="text-sm text-rose-600">{state.error}</span>}
    </form>
  );
}
