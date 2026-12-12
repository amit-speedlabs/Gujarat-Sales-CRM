import Link from "next/link";
import { notFound } from "next/navigation";
import { MergeForm } from "@/components/MergeForm";
import { Empty, PageHeader, Section } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { checkDuplicates } from "@/server/prospect-actions";

const COMPARE: [string, string][] = [
  ["crmId", "CRM ID"], ["schoolName", "School name"], ["category", "Category"], ["schoolType", "Type"],
  ["phone", "Phone"], ["email", "Email"], ["affiliationNo", "Affiliation no."], ["address", "Address"],
  ["pinCode", "PIN"], ["state", "State"], ["district", "District"], ["city", "City"], ["area", "Area"],
  ["principalName", "Principal"], ["principalPhone", "Principal phone"], ["coordinatorName", "Coordinator"],
  ["studentCount", "Students"], ["feeMin", "Fee from"], ["feeMax", "Fee to"], ["mediumOfInstruction", "Medium"],
  ["estimatedPotential", "Potential"],
];

export default async function MergePage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string; q?: string }> }) {
  await requirePermission("prospects.merge");
  const { id } = await params;
  const { with: withId, q } = await searchParams;
  const load = (pid: string) => prisma.prospect.findUnique({
    where: { id: pid },
    include: {
      stage: true, assignedTo: { select: { name: true } },
      _count: { select: { statusHistory: true, meetings: true, followUps: true, contacts: true, programmes: true } },
    },
  });
  const primary = await load(id);
  if (!primary || !primary.isActive) notFound();

  const detected = await checkDuplicates(primary, primary.id);
  const searched = q
    ? await prisma.prospect.findMany({
        where: { isActive: true, NOT: { id }, OR: [{ crmId: { contains: q, mode: "insensitive" } }, { schoolName: { contains: q, mode: "insensitive" } }] },
        take: 10, include: { stage: true },
      })
    : [];
  const other = withId ? await load(withId) : null;

  return (
    <>
      <PageHeader title="Merge duplicate records" subtitle={`Keep ${primary.crmId} · ${primary.schoolName} and merge another record into it`}
        actions={<Link href={`/prospects/${id}`} className="btn-secondary">Back</Link>} />

      {!other && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Section title="Detected duplicates">
            {detected.length === 0 ? <Empty>No likely duplicates detected.</Empty> : (
              <ul className="divide-y divide-slate-100">
                {detected.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <div className="font-medium">{d.schoolName}</div>
                      <div className="text-xs text-slate-500">{d.crmId} · {d.city} · {d.reasons.join(", ")}</div>
                    </div>
                    <Link className="btn-secondary px-2.5 py-1 text-xs" href={`?with=${d.id}`}>Compare</Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Find a record">
            <form className="mb-3 flex gap-2">
              <input name="q" defaultValue={q} placeholder="CRM ID or school name" className="input" />
              <button className="btn-secondary">Search</button>
            </form>
            <ul className="divide-y divide-slate-100">
              {searched.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div><div className="font-medium">{s.schoolName}</div><div className="text-xs text-slate-500">{s.crmId} · {s.city} · {s.stage.name}</div></div>
                  <Link className="btn-secondary px-2.5 py-1 text-xs" href={`?with=${s.id}`}>Compare</Link>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      {other && (
        <Section title="Compare records" actions={<Link href={`/prospects/${other.id}/merge?with=${primary.id}`} className="text-xs font-medium text-brand-600 hover:underline">Keep the other record instead</Link>}>
          <div className="scroll-x overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead><tr><th className="th">Field</th><th className="th">Keep (primary)</th><th className="th">Merge in (will be retired)</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARE.map(([key, label]) => {
                  const a = (primary as Record<string, unknown>)[key];
                  const b = (other as Record<string, unknown>)[key];
                  const fills = (a === null || a === "") && b !== null && b !== "";
                  return (
                    <tr key={key}>
                      <td className="td text-xs text-slate-500">{label}</td>
                      <td className="td">{a === null || a === "" ? (fills ? <span className="text-emerald-700">← {String(b)}</span> : "—") : String(a)}</td>
                      <td className="td text-slate-500">{b === null || b === "" ? "—" : String(b)}</td>
                    </tr>
                  );
                })}
                <tr><td className="td text-xs text-slate-500">Stage</td><td className="td">{primary.stage.name}</td><td className="td text-slate-500">{other.stage.name}</td></tr>
                <tr><td className="td text-xs text-slate-500">Owner</td><td className="td">{primary.assignedTo?.name ?? "—"}</td><td className="td text-slate-500">{other.assignedTo?.name ?? "—"}</td></tr>
                <tr><td className="td text-xs text-slate-500">Created</td><td className="td">{formatDate(primary.createdAt)}</td><td className="td text-slate-500">{formatDate(other.createdAt)}</td></tr>
                <tr>
                  <td className="td text-xs text-slate-500">History</td>
                  <td className="td text-xs">{primary._count.statusHistory} status changes · {primary._count.meetings} visits & meetings · {primary._count.followUps} follow-ups · {primary._count.contacts} contacts</td>
                  <td className="td text-xs text-slate-500">{other._count.statusHistory} status changes · {other._count.meetings} visits & meetings · {other._count.followUps} follow-ups · {other._count.contacts} contacts</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="my-4 text-sm text-slate-600">
            Merging moves all status history, visits & meetings, follow-ups, contacts and programmes from {other.crmId} to {primary.crmId}, fills the
            blank fields shown in green, and keeps {other.crmId} as an inactive record that points here. This is logged in the audit trail.
          </p>
          <div className="flex flex-wrap gap-2">
            <MergeForm primaryId={primary.id} duplicateId={other.id} duplicateLabel={other.crmId} />
            <Link href={`/prospects/${id}/merge`} className="btn-ghost">Pick a different record</Link>
          </div>
        </Section>
      )}
    </>
  );
}
