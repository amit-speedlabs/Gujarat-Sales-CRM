import Link from "next/link";
import { PRIORITY_COLORS, STAGE_COLORS } from "@/lib/constants";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StageBadge({ name, color }: { name: string; color: string }) {
  return <span className={`badge ${STAGE_COLORS[color] ?? STAGE_COLORS.slate}`}>{name}</span>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <span className={`badge ${PRIORITY_COLORS[priority] ?? STAGE_COLORS.slate}`}>{priority}</span>;
}

/** All / Schools / Coaching switch. `href(type)` builds the link; type undefined = all. */
export function TypeTabs({ current, href, className = "" }: { current?: string; href: (type?: string) => string; className?: string }) {
  const tabs: [string, string | undefined][] = [["All", undefined], ["Schools", "School"], ["Coaching", "Coaching"]];
  return (
    <div className={`inline-flex rounded-lg bg-slate-100 p-1 text-sm ${className}`} aria-label="School or coaching">
      {tabs.map(([label, t]) => (
        <Link key={label} href={href(t)} aria-current={current === t ? "page" : undefined}
          className={`tap rounded-md px-3 py-1.5 ${current === t ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>
      ))}
    </div>
  );
}

/** School / Coaching marker. Schools are the default, so the badge is quieter for them. */
export function TypeBadge({ type }: { type: string }) {
  return type === "Coaching"
    ? <span className="badge bg-teal-50 text-teal-700 ring-teal-200">Coaching</span>
    : <span className="badge bg-slate-50 text-slate-600 ring-slate-200">School</span>;
}

export function StatCard({ label, value, hint, href }: { label: string; value: React.ReactNode; hint?: string; href?: string }) {
  const body = (
    <div className="card p-4 transition hover:border-brand-200">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 break-words text-xl font-semibold tabular-nums text-slate-900 sm:text-2xl">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-800">{value || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}
