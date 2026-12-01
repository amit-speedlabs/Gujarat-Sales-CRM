import { ProspectList, type ListParams } from "@/components/ProspectList";
import { PageHeader, PendingSpec } from "@/components/ui";
import { getScope } from "@/lib/auth";
import { prospectScopeWhere } from "@/lib/scope";
import { OPPORTUNITY_STAGES } from "@/lib/constants";

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const { scopeUser, teamIds } = await getScope();
  return (
    <>
      <PageHeader title="Opportunities" subtitle={`Schools in ${OPPORTUNITY_STAGES.join(", ")}`} />
      <PendingSpec module="Opportunities">For now an opportunity is any school in an active commercial stage. Deal values, products and approvals will follow the PRD.</PendingSpec>
      <ProspectList
        baseWhere={{ AND: [prospectScopeWhere(scopeUser, teamIds), { stage: { name: { in: OPPORTUNITY_STAGES } } }] }}
        params={await searchParams} basePath="/opportunities"
      />
    </>
  );
}
