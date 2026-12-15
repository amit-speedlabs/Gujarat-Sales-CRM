"use client";

import { useMemo, useState } from "react";
import { avgPerStudent, wonRowsFor, type StudentCounts } from "@/lib/won-details";
import { NEP_STAGES } from "@/lib/nep-stages";
import { isCoaching } from "@/lib/account-type";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Inputs for what was signed: students per grade (school) or per course (coaching), the signed
 * value, and the average price per student worked out as you type. Field names: won_<key>, signedValue.
 */
export function WonDetailsFields({
  accountType, suggested, initialCounts = {}, initialValue, quotedAmount,
}: {
  accountType: string; suggested: string[]; initialCounts?: StudentCounts; initialValue?: number | null; quotedAmount: number;
}) {
  const rows = wonRowsFor(accountType);
  const coaching = isCoaching(accountType);
  const startKeys = new Set([...suggested, ...Object.keys(initialCounts)]);
  const [showAll, setShowAll] = useState(startKeys.size === 0);
  const [counts, setCounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initialCounts).map(([k, v]) => [k, String(v)])));
  const [value, setValue] = useState(initialValue ? String(initialValue) : quotedAmount ? String(quotedAmount) : "");

  const visible = showAll ? rows : rows.filter((r) => startKeys.has(r.key));
  const total = useMemo(() => Object.values(counts).reduce((a, v) => a + (Math.max(0, Math.round(Number(v))) || 0), 0), [counts]);
  const avg = avgPerStudent(Number(value) || 0, total);

  // Group school grades under their NEP stage heading.
  const groups: { title?: string; rows: typeof rows }[] = coaching
    ? [{ rows: visible }]
    : NEP_STAGES.map((s) => ({ title: `${s.name} (${s.range})`, rows: visible.filter((r) => r.group === s.key) })).filter((g) => g.rows.length);

  return (
    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
      <div>
        <p className="text-sm font-medium text-slate-800">{coaching ? "Students signed per course / batch" : "Students signed per grade"}</p>
        <p className="text-xs text-slate-500">Leave a box empty if that {coaching ? "course" : "grade"} is not in the deal.</p>
      </div>
      {groups.map((g, i) => (
        <div key={g.title ?? i}>
          {g.title && <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{g.title}</p>}
          <div className={`grid gap-2 ${coaching ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-3 sm:grid-cols-4"}`}>
            {g.rows.map((r) => (
              <label key={r.key} className="block">
                <span className="block truncate text-xs text-slate-600">{r.label}</span>
                <input
                  type="number" inputMode="numeric" min={0} step={1} name={`won_${r.key}`} className="input tabular-nums" placeholder="0"
                  value={counts[r.key] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [r.key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      {/* Keep hidden values for rows that were filled and then hidden, so nothing is lost. */}
      {!showAll && Object.entries(counts).filter(([k]) => !visible.some((r) => r.key === k)).map(([k, v]) => <input key={k} type="hidden" name={`won_${k}`} value={v} />)}
      {!showAll && (
        <button type="button" className="text-xs font-medium text-brand-600" onClick={() => setShowAll(true)}>
          Show all {coaching ? "courses" : "grades"}
        </button>
      )}
      <label className="block">
        <span className="block text-sm font-medium text-slate-800">Signed deal value (₹)</span>
        <input type="number" inputMode="numeric" min={1} step="any" name="signedValue" required className="input tabular-nums" value={value} onChange={(e) => setValue(e.target.value)} />
        {quotedAmount > 0 && <span className="text-xs text-slate-500">Quoted {inr(quotedAmount)}. Change it if the final value was different.</span>}
      </label>
      <div className="grid grid-cols-2 gap-2 rounded-md bg-white p-2 text-sm ring-1 ring-slate-200">
        <div><p className="text-xs text-slate-500">Total students</p><p className="font-semibold tabular-nums">{total.toLocaleString("en-IN")}</p></div>
        <div><p className="text-xs text-slate-500">Avg price / student</p><p className="font-semibold tabular-nums">{avg ? inr(avg) : "—"}</p></div>
      </div>
    </div>
  );
}
