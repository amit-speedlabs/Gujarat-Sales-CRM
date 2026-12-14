"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, useTransition } from "react";
import { saveOpportunity } from "@/server/opportunity-actions";
import { lineAmount, totalAmount, type LineInput } from "@/lib/opportunity";
import { formatINR } from "@/lib/format";
import { Icon } from "./Icon";
import { SearchSelect } from "@/components/SearchSelect";

type Opt = { id: string; label: string };

export function OpportunityForm({
  initial, schools, programmes, owners, defaultProspectId, defaultYear, threshold, currentUserId,
}: {
  initial?: { id: string; name: string; academicYear: string | null; expectedCloseDate: string | null; notes: string | null; lines: LineInput[] };
  schools: Opt[]; programmes: Opt[]; owners: Opt[]; defaultProspectId?: string; defaultYear: string; threshold: number; currentUserId: string;
}) {
  const [state, action, pending] = useActionState(saveOpportunity, undefined);
  const [, startTransition] = useTransition();
  const [lines, setLines] = useState<LineInput[]>(initial?.lines ?? [{ programmeId: "", students: null, pricePerUnit: null, amount: null }]);
  const total = useMemo(() => totalAmount(lines.filter((l) => l.programmeId)), [lines]);
  const set = (i: number, patch: Partial<LineInput>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const numOrNull = (v: string) => (v === "" ? null : Number(v));

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      {state?.error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</div>}

      <section className="card grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5">
        {!initial && (
          <div className="sm:col-span-2">
            <label className="label">School / institute *</label>
            <SearchSelect name="prospectId" defaultValue={defaultProspectId ?? ""} className="input" required>
              <option value="" disabled>Select school or institute…</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </SearchSelect>
          </div>
        )}
        <div className="sm:col-span-2">
          <label className="label">Opportunity name</label>
          <input name="name" defaultValue={initial?.name} className="input" placeholder="Defaults to “<name> <academic year>”" />
        </div>
        <div>
          <label className="label">Academic year</label>
          <input name="academicYear" defaultValue={initial?.academicYear ?? defaultYear} className="input" placeholder="2026-27" />
        </div>
        <div>
          <label className="label">Expected close date</label>
          <input name="expectedCloseDate" type="date" defaultValue={initial?.expectedCloseDate ?? ""} className="input" />
        </div>
        {!initial && owners.length > 1 && (
          <div>
            <label className="label">Owner</label>
            <SearchSelect name="ownerId" defaultValue={currentUserId} className="input">{owners.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</SearchSelect>
          </div>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Programmes & value</h2>
          <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setLines([...lines, { programmeId: "", students: null, pricePerUnit: null, amount: null }])}>
            <Icon name="plus" className="h-3.5 w-3.5" /> Add programme
          </button>
        </div>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-center">
              <SearchSelect value={l.programmeId} onChange={(e) => set(i, { programmeId: e.target.value })} className="input col-span-2 sm:col-span-1" aria-label="Programme">
                <option value="">Programme…</option>
                {programmes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </SearchSelect>
              <input type="number" min={0} placeholder="Students" value={l.students ?? ""} onChange={(e) => set(i, { students: numOrNull(e.target.value) })} className="input" aria-label="Students" />
              <input type="number" min={0} placeholder="₹ per student" value={l.pricePerUnit ?? ""} onChange={(e) => set(i, { pricePerUnit: numOrNull(e.target.value) })} className="input" aria-label="Price per student" />
              {l.students && l.pricePerUnit ? (
                <div className="input bg-slate-50 tabular-nums">{formatINR(lineAmount(l))}</div>
              ) : (
                <input type="number" min={0} placeholder="₹ total" value={l.amount ?? ""} onChange={(e) => set(i, { amount: numOrNull(e.target.value) })} className="input" aria-label="Amount" />
              )}
              <button type="button" className="btn-ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Icon name="x" /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
          <span className="text-slate-500">{threshold > 0 && total >= threshold ? `Needs manager approval (₹${threshold.toLocaleString("en-IN")}+)` : "Total"}</span>
          <span className="text-lg font-semibold tabular-nums">{formatINR(total)}</span>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <label className="label">Notes</label>
        <textarea name="notes" rows={3} defaultValue={initial?.notes ?? ""} className="input" />
      </section>

      <div className="flex justify-end gap-2">
        <Link href={initial ? `/opportunities/${initial.id}` : "/opportunities"} className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : initial ? "Save changes" : "Create opportunity"}</button>
      </div>
    </form>
  );
}
