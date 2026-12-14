import Link from "next/link";
import { ProspectList, type ListParams } from "@/components/ProspectList";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { requirePermission } from "@/lib/auth";

export default async function MyProspectsPage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const user = await requirePermission("prospects.create");
  return (
    <>
      <PageHeader
        title="My Prospects"
        subtitle="Schools and coaching institutes assigned to you"
        actions={<Link href="/prospects/new" className="btn-primary"><Icon name="plus" /> Add New Prospect</Link>}
      />
      <ProspectList baseWhere={{ assignedToId: user.id }} params={await searchParams} basePath="/prospects" />
    </>
  );
}
