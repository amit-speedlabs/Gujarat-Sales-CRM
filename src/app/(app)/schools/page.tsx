import Link from "next/link";
import { ProspectList, type ListParams } from "@/components/ProspectList";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { prospectScopeWhere } from "@/lib/scope";

export default async function AllSchoolsPage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const { user, scopeUser, teamIds } = await getScope();
  const viewAll = can(user.role, "prospects.viewAll");
  const owners = await prisma.user.findMany({
    where: viewAll ? {} : { id: { in: teamIds } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <PageHeader
        title="All Institutes"
        subtitle={viewAll ? "Every school and coaching institute in the CRM" : "Schools and coaching institutes in your team and region"}
        actions={can(user.role, "prospects.create") && <Link href="/prospects/new" className="btn-primary"><Icon name="plus" /> Add New Prospect</Link>}
      />
      <ProspectList baseWhere={prospectScopeWhere(scopeUser, teamIds)} params={await searchParams} basePath="/schools" showOwnerFilter owners={owners} />
    </>
  );
}
