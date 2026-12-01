import { PageHeader, PendingSpec, Section } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirect } from "next/navigation";

export default async function ImportExportPage() {
  const user = await requireUser();
  if (!can(user.role, "data.export") && !can(user.role, "data.import")) redirect("/?denied=1");
  return (
    <>
      <PageHeader title="Import / Export" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {can(user.role, "data.export") && (
          <Section title="Export prospects">
            <p className="mb-4 text-sm text-slate-600">Download every school you can see as a CSV (opens in Excel or Google Sheets). Exports are recorded in the audit log.</p>
            <a href="/api/export/prospects" className="btn-primary"><Icon name="download" /> Download CSV</a>
          </Section>
        )}
        {can(user.role, "data.import") && (
          <Section title="Import prospects">
            <PendingSpec module="Bulk import">Column mapping and duplicate handling for imports will follow the Import / Export section of the PRD.</PendingSpec>
          </Section>
        )}
      </div>
    </>
  );
}
