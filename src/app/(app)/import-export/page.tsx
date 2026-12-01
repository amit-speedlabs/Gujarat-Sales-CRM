import { redirect } from "next/navigation";
import { PageHeader, Section } from "@/components/ui";
import { ImportForm } from "@/components/ImportForm";
import { Icon } from "@/components/Icon";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { resolveRange } from "@/lib/format";

const EXPORTS: [string, string, string, boolean][] = [
  ["prospects", "Schools / prospects", "Every school you can see, with all profile fields", false],
  ["opportunities", "Opportunities", "All deals with programme-wise values and approval status", false],
  ["visits", "Daily visits", "Visit reports with GPS check-in, outcome and next steps", true],
  ["meetings", "Meetings", "Scheduled and completed meetings with minutes and reviews", true],
  ["followups", "Follow-ups & tasks", "Tasks due in the period and their status", true],
  ["activity", "Team activity summary", "Per-salesperson activity totals for the period", true],
];

export default async function ImportExportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireUser();
  if (!can(user.role, "data.export") && !can(user.role, "data.import")) redirect("/?denied=1");
  const range = resolveRange(await searchParams, "month");
  return (
    <>
      <PageHeader title="Import / Export" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {can(user.role, "data.export") && (
          <Section title="Export to CSV">
            <form className="mb-4 flex flex-wrap items-end gap-2">
              <div><label className="label">From</label><input type="date" name="from" defaultValue={range.from} className="input" /></div>
              <div><label className="label">To</label><input type="date" name="to" defaultValue={range.to} className="input" /></div>
              <button className="btn-secondary">Set period</button>
            </form>
            <p className="mb-3 text-xs text-slate-500">Exports only include records you can see and are recorded in the audit log. CSV files open in Excel and Google Sheets.</p>
            <ul className="divide-y divide-slate-100">
              {EXPORTS.map(([key, title, desc, ranged]) => (
                <li key={key} className="flex items-center justify-between gap-3 py-2.5">
                  <div><div className="text-sm font-medium">{title}</div><div className="text-xs text-slate-500">{desc}{ranged ? ` (${range.from} to ${range.to})` : ""}</div></div>
                  <a href={`/api/export/${key}?from=${range.from}&to=${range.to}`} className="btn-secondary shrink-0 px-2.5 py-1.5 text-xs"><Icon name="download" /> CSV</a>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {can(user.role, "data.import") && (
          <Section title="Import schools from CSV" actions={<a href="/api/import/template" className="text-xs font-medium text-brand-600">Download template</a>}>
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>Use the template, or a schools export from this CRM. Only “School Name” is required.</li>
              <li>Lead source, channel and programmes must match names in Settings. Separate programmes with “;”.</li>
              <li>“Assigned To Email” must be an active user; otherwise schools are assigned to you.</li>
              <li>Check the file first. Nothing is saved until you press Import.</li>
            </ol>
            <ImportForm />
          </Section>
        )}
      </div>
    </>
  );
}
