import { PageHeader } from "@/components/ui";
import { VisitForm } from "@/components/VisitForm";
import { getScope, requirePermission } from "@/lib/auth";
import { getMasterData, getSchoolOptions } from "@/server/queries";

export default async function NewVisitPage({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  await requirePermission("prospects.edit");
  const { prospect } = await searchParams;
  const { scopeUser, teamIds } = await getScope();
  const [schools, { stages }] = await Promise.all([getSchoolOptions(scopeUser, teamIds), getMasterData()]);
  return (
    <>
      <PageHeader title="Log a school visit" subtitle="Check in at the school, record what happened and set the next step." />
      <div className="max-w-3xl">
        <VisitForm schools={schools} stages={stages.map((s) => ({ id: s.id, label: s.name }))} defaultProspectId={prospect} />
      </div>
    </>
  );
}
