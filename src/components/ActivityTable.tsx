import Link from "next/link";
import type { ActivityRow } from "@/server/metrics";
import { formatINR } from "@/lib/format";
import { ROLES, isRole } from "@/lib/roles";

export function ActivityTable({ rows, from, to }: { rows: ActivityRow[]; from: string; to: string }) {
  const total = rows.reduce(
    (a, r) => ({ visits: a.visits + r.visits, meetings: a.meetings + r.meetingsHeld, tasks: a.tasks + r.tasksDone, overdue: a.overdue + r.overdueTasks, prospects: a.prospects + r.newProspects, opps: a.opps + r.oppsCreated, pipeline: a.pipeline + r.openPipeline, won: a.won + r.wonValue }),
    { visits: 0, meetings: 0, tasks: 0, overdue: 0, prospects: 0, opps: 0, pipeline: 0, won: 0 },
  );
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr>
            <th className="th">Salesperson</th><th className="th text-right">Visits</th><th className="th text-right">Schools</th>
            <th className="th text-right">GPS %</th><th className="th text-right">Meetings</th><th className="th text-right">Tasks done</th>
            <th className="th text-right">Overdue</th><th className="th text-right">New prospects</th><th className="th text-right">Opps</th>
            <th className="th text-right">Open pipeline</th><th className="th text-right">Won</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.userId} className="hover:bg-slate-50">
              <td className="td whitespace-nowrap"><Link href={`/visits?from=${from}&to=${to}&owner=${r.userId}`} className="font-medium hover:text-brand-600">{r.name}</Link><div className="text-xs text-slate-500">{isRole(r.role) ? ROLES[r.role] : r.role}</div></td>
              <td className="td text-right tabular-nums">{r.visits}</td>
              <td className="td text-right tabular-nums">{r.schoolsVisited}</td>
              <td className="td text-right tabular-nums">{r.visits ? `${Math.round((r.gpsVisits / r.visits) * 100)}%` : "—"}</td>
              <td className="td text-right tabular-nums">{r.meetingsHeld}</td>
              <td className="td text-right tabular-nums">{r.tasksDone}</td>
              <td className={`td text-right tabular-nums ${r.overdueTasks ? "font-medium text-rose-600" : ""}`}>{r.overdueTasks}</td>
              <td className="td text-right tabular-nums">{r.newProspects}</td>
              <td className="td text-right tabular-nums">{r.oppsCreated}</td>
              <td className="td text-right tabular-nums">{formatINR(r.openPipeline)}</td>
              <td className="td text-right tabular-nums">{formatINR(r.wonValue)}</td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-semibold">
            <td className="td">Total</td><td className="td text-right">{total.visits}</td><td className="td" /><td className="td" />
            <td className="td text-right">{total.meetings}</td><td className="td text-right">{total.tasks}</td><td className="td text-right">{total.overdue}</td>
            <td className="td text-right">{total.prospects}</td><td className="td text-right">{total.opps}</td>
            <td className="td text-right">{formatINR(total.pipeline)}</td><td className="td text-right">{formatINR(total.won)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function TrendBars({ data, label }: { data: { date: string; count: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div>
      <div className="flex h-32 items-end gap-1" role="img" aria-label={label}>
        {data.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="mb-0.5 text-[10px] tabular-nums text-slate-500">{d.count || ""}</span>
            <div className="flex w-full flex-1 items-end">
              <div className="w-full rounded-t bg-brand-500" style={{ height: `${Math.max(2, (d.count / max) * 100)}%` }} title={`${d.date}: ${d.count}`} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400"><span>{data[0]?.date.slice(5)}</span><span>{data.at(-1)?.date.slice(5)}</span></div>
    </div>
  );
}
