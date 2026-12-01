"use client";

import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { rescheduleFollowUp } from "@/server/prospect-actions";

export function RescheduleTask({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-ghost px-2 py-1 text-xs">Reschedule</button>;
  return (
    <ActionForm action={rescheduleFollowUp} submitLabel="Save" submitClassName="btn-secondary px-2 py-1 text-xs" className="flex flex-wrap items-center gap-1" successMessage="Rescheduled.">
      <input type="hidden" name="id" value={id} />
      <input name="dueAt" type="datetime-local" className="input w-auto py-1 text-xs" required />
      <input name="note" placeholder="Why?" className="input w-28 py-1 text-xs" />
    </ActionForm>
  );
}
