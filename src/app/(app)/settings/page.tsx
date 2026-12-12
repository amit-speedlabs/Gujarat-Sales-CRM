import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader, Section, StageBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { STAGE_COLORS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { addMasterItem, saveApprovalThreshold, updateMasterItem } from "@/server/settings-actions";
import { getApprovalThreshold } from "@/server/settings";
import { SearchSelect } from "@/components/SearchSelect";

type Item = { id: string; name: string; order: number; isActive: boolean; color?: string };

function MasterList({ kind, title, items, note }: { kind: string; title: string; items: Item[]; note?: string }) {
  return (
    <Section title={title}>
      {note && <p className="mb-3 text-xs text-slate-500">{note}</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i.id} className="py-2">
            <form action={updateMasterItem} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="id" value={i.id} />
              <input name="order" type="number" defaultValue={i.order} className="input w-16" aria-label="Order" />
              <input name="name" defaultValue={i.name} className={`input order-first min-w-0 basis-full sm:order-none sm:basis-0 sm:flex-1 ${i.isActive ? "" : "text-slate-400 line-through"}`} aria-label="Name" />
              {i.color !== undefined && (
                <SearchSelect name="color" defaultValue={i.color} className="input w-28" aria-label="Colour">
                  {Object.keys(STAGE_COLORS).map((c) => <option key={c}>{c}</option>)}
                </SearchSelect>
              )}
              <button className="btn-secondary px-2.5 py-1.5 text-xs">Save</button>
              <button name="toggle" value={i.isActive ? "off" : "on"} className="btn-ghost px-2.5 py-1.5 text-xs">{i.isActive ? "Deactivate" : "Activate"}</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={addMasterItem} className="mt-3 flex gap-2">
        <input type="hidden" name="kind" value={kind} />
        <input name="name" placeholder="Add new…" className="input" required />
        <button className="btn-primary">Add</button>
      </form>
    </Section>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const manage = can(user.role, "settings.manage");
  const auditView = can(user.role, "audit.view");
  if (!manage && !auditView) redirect("/?denied=1");
  const { tab = manage ? "master" : "audit" } = await searchParams;

  const tabs = [manage && ["master", "Master data"], auditView && ["audit", "Audit log"]].filter(Boolean) as string[][];
  return (
    <>
      <PageHeader title="Settings" />
      <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:inline-flex">
        {tabs.map(([k, label]) => (
          <Link key={k} href={`?tab=${k}`} className={`flex-1 rounded-md px-3 py-1.5 text-center ${tab === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>
        ))}
      </div>
      {tab === "master" && manage && <MasterData />}
      {tab === "audit" && auditView && <AuditLog />}
    </>
  );
}

async function MasterData() {
  const [stages, sources, channels, programmes] = await Promise.all([
    prisma.salesStage.findMany({ orderBy: { order: "asc" } }),
    prisma.leadSource.findMany({ orderBy: { order: "asc" } }),
    prisma.channel.findMany({ orderBy: { order: "asc" } }),
    prisma.programme.findMany({ orderBy: { order: "asc" } }),
  ]);
  const threshold = await getApprovalThreshold();
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <div className="xl:col-span-2">
        <Section title="Opportunity approvals">
          <form action={saveApprovalThreshold} className="flex flex-wrap items-end gap-2">
            <div>
              <label className="label" htmlFor="threshold">Deals at or above this value (₹) need State Head / RSM approval. Use 0 to turn approvals off.</label>
              <input id="threshold" name="threshold" type="number" min={0} step={1000} defaultValue={threshold} className="input w-48" />
            </div>
            <button className="btn-primary">Save</button>
          </form>
        </Section>
      </div>
      <MasterList kind="salesStage" title="Sales stages" items={stages}
        note="The lowest-ordered active stage is used for new prospects. Deactivated stages stay on existing records and in history." />
      <div className="space-y-6">
        <Section title="Stage preview">
          <div className="flex flex-wrap gap-1.5">{stages.filter((s) => s.isActive).map((s) => <StageBadge key={s.id} name={s.name} color={s.color} />)}</div>
        </Section>
        <MasterList kind="leadSource" title="Lead sources" items={sources} />
      </div>
      <MasterList kind="channel" title="Prospect channels" items={channels} />
      <MasterList kind="programme" title="Programmes" items={programmes} />
    </div>
  );
}

async function AuditLog() {
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { name: true } } } });
  return (
    <div className="card scroll-x overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50"><tr><th className="th">When</th><th className="th">User</th><th className="th">Action</th><th className="th">Record</th><th className="th">Details</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="td whitespace-nowrap text-xs">{formatDateTime(l.createdAt)}</td>
              <td className="td">{l.user?.name ?? "System"}</td>
              <td className="td">{l.action}</td>
              <td className="td text-xs">{l.entity === "Prospect" && l.entityId ? <Link className="text-brand-600 hover:underline" href={`/prospects/${l.entityId}`}>{l.entity}</Link> : l.entity}</td>
              <td className="td max-w-md truncate font-mono text-[11px] text-slate-500" title={l.details ?? ""}>{l.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
