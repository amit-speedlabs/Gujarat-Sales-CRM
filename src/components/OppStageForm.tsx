"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SearchSelect } from "@/components/SearchSelect";
import { WonDetailsFields } from "@/components/WonDetailsFields";
import { LOST_REASONS } from "@/lib/opportunity";
import { updateOppStage } from "@/server/opportunity-actions";

/** Move-stage form. Picking Won asks what was signed; picking Lost asks why. */
export function OppStageForm({
  id, stages, accountType, suggested, quotedAmount,
}: {
  id: string; stages: { name: string; disabled: boolean; note?: string }[];
  accountType: string; suggested: string[]; quotedAmount: number;
}) {
  const [stage, setStage] = useState("");
  return (
    <ActionForm action={updateOppStage} submitLabel={stage === "Won" ? "Mark as won" : "Update stage"} resetOnSuccess>
      <input type="hidden" name="id" value={id} />
      <SearchSelect name="stage" className="input" value={stage} onChange={(e) => setStage(e.target.value)} required aria-label="New stage">
        <option value="" disabled>New stage…</option>
        {stages.map((s) => <option key={s.name} value={s.name} disabled={s.disabled}>{s.name}{s.note ? ` (${s.note})` : ""}</option>)}
      </SearchSelect>
      {stage === "Lost" && (
        <SearchSelect name="lostReason" className="input" defaultValue="" required aria-label="Lost reason">
          <option value="" disabled>Why was it lost?…</option>
          {LOST_REASONS.map((r) => <option key={r}>{r}</option>)}
        </SearchSelect>
      )}
      {stage === "Won" && <WonDetailsFields accountType={accountType} suggested={suggested} quotedAmount={quotedAmount} />}
      <textarea name="remarks" rows={2} className="input" placeholder="Remarks" required />
    </ActionForm>
  );
}
