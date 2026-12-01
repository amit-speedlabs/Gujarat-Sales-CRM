"use client";

import { useActionState, useRef, useTransition } from "react";
import { importProspects } from "@/server/import-actions";

const STYLE: Record<string, string> = {
  create: "bg-sky-50 text-sky-700 ring-sky-200", created: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  duplicate: "bg-amber-50 text-amber-800 ring-amber-200", skipped: "bg-amber-50 text-amber-800 ring-amber-200",
  error: "bg-rose-50 text-rose-700 ring-rose-200",
};
const LABEL: Record<string, string> = { create: "Will create", created: "Created", duplicate: "Duplicate", skipped: "Skipped", error: "Error" };

export function ImportForm() {
  const [state, action, pending] = useActionState(importProspects, undefined);
  const [, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const submit = (mode: "preview" | "import") => {
    const fd = new FormData(ref.current!);
    fd.set("mode", mode);
    start(() => action(fd));
  };
  const canCommit = state?.rows && !state.committed && state.rows.some((r) => r.status === "create");
  return (
    <div className="space-y-4">
      <form ref={ref} className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("preview"); }}>
        <input type="file" name="file" accept=".csv,text/csv" required className="block w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" />
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="duplicates" value="skip" defaultChecked className="accent-brand-600" /> Skip likely duplicates</label>
          <label className="flex items-center gap-2"><input type="radio" name="duplicates" value="import" className="accent-brand-600" /> Import them anyway</label>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" disabled={pending}>{pending ? "Checking…" : "1. Check file"}</button>
          <button type="button" className="btn-primary" disabled={pending || !canCommit} onClick={() => submit("import")}>2. Import</button>
        </div>
      </form>
      {state?.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state?.summary && <p className={`rounded-lg px-3 py-2 text-sm ${state.committed ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{state.summary}</p>}
      {!!state?.unknownColumns?.length && <p className="text-xs text-slate-500">Ignored columns: {state.unknownColumns.join(", ")}</p>}
      {state?.rows && (
        <div className="max-h-96 overflow-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50"><tr><th className="th">Row</th><th className="th">School</th><th className="th">Result</th><th className="th">Detail</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {state.rows.map((r) => (
                <tr key={r.row}><td className="td tabular-nums">{r.row}</td><td className="td">{r.school}</td><td className="td"><span className={`badge ${STYLE[r.status]}`}>{LABEL[r.status]}</span></td><td className="td text-xs text-slate-600">{r.detail}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
