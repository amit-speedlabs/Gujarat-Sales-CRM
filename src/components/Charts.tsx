import Link from "next/link";

// Lightweight server-rendered charts: single-hue (brand) marks, thin bars with rounded data
// ends, native hover tooltips, and the numbers always visible as text beside the marks.

export type BarRow = { label: string; value: number; display?: string; hint?: string; href?: string };

/** Horizontal bars for ranked categories. */
export function BarList({ rows, format = (n) => n.toLocaleString("en-IN"), empty = "No data", max }: {
  rows: BarRow[]; format?: (n: number) => string; empty?: string; max?: number;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-400">{empty}</p>;
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const label = r.href ? <Link href={r.href} className="hover:text-brand-600 hover:underline">{r.label}</Link> : r.label;
        const shown = r.display ?? format(r.value);
        return (
          <li key={r.label} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr_auto]"
            title={`${r.label}: ${shown}${r.hint ? ` · ${r.hint}` : ""}`}>
            <span className="truncate text-slate-700">{label}</span>
            <div className="h-2.5 rounded-full bg-slate-100">
              <div className="h-2.5 rounded-full bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%` }} />
            </div>
            <span className="text-right tabular-nums text-slate-900">{shown}{r.hint && <span className="ml-1.5 text-xs text-slate-500">{r.hint}</span>}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Vertical columns for a time series (months). Labels the latest and the peak value. */
export function ColumnChart({ points, format = (n) => n.toLocaleString("en-IN"), height = 140 }: {
  points: { label: string; short?: string; value: number }[]; format?: (n: number) => string; height?: number;
}) {
  const top = Math.max(1, ...points.map((p) => p.value));
  const peak = points.reduce((a, p, i) => (p.value > points[a].value ? i : a), 0);
  const allZero = points.every((p) => p.value === 0);
  return (
    <div>
      <div className="relative flex items-end gap-1.5 border-b border-slate-200 sm:gap-2" style={{ height }}>
        {points.map((p, i) => {
          const h = (p.value / top) * (height - 22);
          const showLabel = !allZero && (i === points.length - 1 || i === peak);
          return (
            <div key={p.label} className="group relative flex h-full flex-1 flex-col items-center justify-end" title={`${p.label}: ${format(p.value)}`}>
              {showLabel && <span className="mb-1 whitespace-nowrap text-[11px] tabular-nums text-slate-700">{format(p.value)}</span>}
              <div className="w-full max-w-[2.5rem] rounded-t bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ height: Math.max(p.value > 0 ? 3 : 0, h) }} />
              <span className="pointer-events-none absolute -top-1 hidden -translate-y-full whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-[11px] text-white shadow group-hover:block">{p.label}: {format(p.value)}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5 sm:gap-2">
        {points.map((p) => <span key={p.label} className="flex-1 truncate text-center text-[11px] text-slate-500">{p.short ?? p.label}</span>)}
      </div>
    </div>
  );
}

/** Headline number with change against the previous period. */
export function Kpi({ label, value, change, hint, href, goodWhenUp = true }: {
  label: string; value: React.ReactNode; change?: number | null; hint?: string; href?: string; goodWhenUp?: boolean;
}) {
  const tone = change == null || change === 0 ? "text-slate-500" : (change > 0) === goodWhenUp ? "text-emerald-700" : "text-rose-700";
  const body = (
    <div className="card h-full p-4 transition hover:border-brand-200">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 break-words text-xl font-semibold tabular-nums text-slate-900 sm:text-2xl">{value}</div>
      <div className="mt-1 flex flex-wrap gap-x-2 text-xs">
        {change !== undefined && (
          <span className={tone}>{change == null ? "new vs previous period" : `${change > 0 ? "▲" : change < 0 ? "▼" : "■"} ${Math.abs(change)}% vs previous period`}</span>
        )}
        {hint && <span className="text-slate-500">{hint}</span>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Funnel rows: bar = share of all schools, plus step conversion from the stage before. */
export function Funnel({ rows }: { rows: { label: string; reached: number; ofTotal: number | null; fromPrev: number | null; avgDays?: number | null }[] }) {
  return (
    <div className="scroll-x overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr><th className="th">Stage</th><th className="th w-1/3">Schools reached</th><th className="th text-right">Reached</th><th className="th text-right">Step conversion</th><th className="th text-right">Avg days in stage</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.label} title={`${r.label}: ${r.reached} schools (${r.ofTotal ?? 0}% of all)`}>
              <td className="td whitespace-nowrap">{r.label}</td>
              <td className="td"><div className="h-2.5 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-brand-500" style={{ width: `${r.ofTotal ?? 0}%` }} /></div></td>
              <td className="td text-right tabular-nums">{r.reached} <span className="text-xs text-slate-500">({r.ofTotal ?? 0}%)</span></td>
              <td className={`td text-right tabular-nums ${r.fromPrev != null && r.fromPrev < 50 ? "font-medium text-rose-700" : ""}`}>{r.fromPrev == null ? "—" : `${r.fromPrev}%`}</td>
              <td className="td text-right tabular-nums">{r.avgDays == null ? "—" : r.avgDays.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Split bar for parts of a whole, with a legend that carries the numbers (never colour alone). */
export function SplitBar({ parts }: { parts: { label: string; value: number; className: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100">
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} className={`${p.className} first:rounded-l-full last:rounded-r-full`} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${p.className}`} />
            <span className="text-slate-600">{p.label}</span>
            <span className="ml-auto tabular-nums font-medium text-slate-900">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
