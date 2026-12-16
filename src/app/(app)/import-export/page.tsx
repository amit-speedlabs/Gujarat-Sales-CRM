import { redirect } from "next/navigation";
import { PageHeader, Section } from "@/components/ui";
import { ImportForm } from "@/components/ImportForm";
import { RangeFilter } from "@/components/RangeFilter";
import { Icon } from "@/components/Icon";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { resolveRange } from "@/lib/format";

const EXPORTS: [string, string, string, boolean][] = [
  ["prospects", "Schools & coaching institutes", "Every school and institute you can see, with all profile fields and their type", false],
  ["opportunities", "Opportunities", "All deals with programme-wise values and approval status", false],
  ["visits", "Visits, meetings & workshops", "Field visits, meetings and workshops: GPS check-in, outcome, minutes, next steps and reviews", true],
  ["workshops", "Workshops", "Robotics & AI workshops: free or paid, fee, grades, students and teachers attended, trainer, feedback, outcome", true],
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
            <RangeFilter plain basePath="/import-export" from={range.from} to={range.to} />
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
          <Section title="Import schools & coaching institutes from CSV" actions={<a href="/api/import/template" className="text-xs font-medium text-brand-600">Download template</a>}>
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>Use the template, or an export from this CRM. Only “School Name” (the school or institute name) is required.</li>
              <li>“Account Type” is School or Coaching. Blank means School, unless the row lists Exams. For coaching, list exams in “Exams” separated by “;” (JEE, NEET, GUJCET, Foundation, Boards, Olympiad, CUET, Commerce, Govt Exams, Other).</li>
              <li>Lead source, channel and programmes must match names in Settings. Separate programmes with “;”.</li>
              <li>“Assigned To Email” must be an active user; otherwise rows are assigned to you.</li>
              <li>Check the file first. Nothing is saved until you press Import.</li>
            </ol>
            <ImportForm />
          </Section>
        )}
      </div>
    </>
  );
}
