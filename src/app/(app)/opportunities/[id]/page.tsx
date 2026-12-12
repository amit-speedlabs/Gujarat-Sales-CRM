import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { canEditProspect, canViewProspect } from "@/lib/scope";
import { APPROVAL_STYLE, LOST_REASONS, OPP_STAGES, approvalNeeded, stageNeedsApproval } from "@/lib/opportunity";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { decideApproval, updateOppStage } from "@/server/opportunity-actions";
import { getApprovalThreshold } from "@/server/settings";
import { SearchSelect } from "@/components/SearchSelect";


export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, scopeUser, teamIds } = await getScope();
  const o = await prisma.opportunity.findUnique({
    where: { id },
    include: {
      prospect: true, owner: { select: { name: true } }, approver: { select: { name: true } },
      lines: { include: { programme: true } },
    },
  });
  if (!o || !(teamIds.includes(o.ownerId) || canViewProspect(scopeUser, teamIds, o.prospect))) notFound();
  const editable = (teamIds.includes(o.ownerId) || can(user.role, "prospects.viewAll")) && canEditProspect(scopeUser, teamIds, o.prospect);
  const closed = o.stage === "Won" || o.stage === "Lost";
  const threshold = await getApprovalThreshold();
  const blocked = approvalNeeded(o.amount, threshold) && o.approvalStatus !== "Approved";
  const canApprove = can(user.role, "opportunities.approve") && o.ownerId !== user.id && o.approvalStatus === "Pending";

  return (
    <>
      <PageHeader title={o.name} subtitle={`${o.oppId} · ${o.prospect.schoolName} · ${o.owner.name}`}
        actions={<>
          <Link href={`/prospects/${o.prospectId}`} className="btn-secondary">Open school</Link>
          {editable && !closed && <Link href={`/opportunities/${o.id}/edit`} className="btn-primary">Edit</Link>}
        </>} />

      {/* Stage progress */}
      <div className="card mb-6 overflow-x-auto p-3">
        <ol className="flex min-w-max gap-1 text-xs">
          {OPP_STAGES.map((s) => {
            const idx = OPP_STAGES.findIndex((x) => x.name === o.stage);
            const me = OPP_STAGES.findIndex((x) => x.name === s.name);
            const active = s.name === o.stage;
            const done = !closed && me < idx && s.open;
            return (
              <li key={s.name} className={`rounded-md px-3 py-1.5 ${active ? (s.name === "Lost" ? "bg-rose-600 text-white" : "bg-brand-600 text-white") : done ? "bg-brand-50 text-brand-700" : "bg-slate-50 text-slate-500"}`}>
                {s.name} {s.open && <span className="opacity-70">{s.probability}%</span>}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Programmes & value">
            <div className="scroll-x overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr><th className="th">Programme</th><th className="th text-right">Students</th><th className="th text-right">Per student</th><th className="th text-right">Amount</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {o.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="td">{l.programme.name}</td>
                      <td className="td text-right tabular-nums">{l.students?.toLocaleString("en-IN") ?? "—"}</td>
                      <td className="td text-right tabular-nums">{l.pricePerUnit ? formatINR(l.pricePerUnit) : "—"}</td>
                      <td className="td text-right tabular-nums">{formatINR(l.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold"><td className="td" colSpan={3}>Total</td><td className="td text-right tabular-nums">{formatINR(o.amount)}</td></tr>
                  <tr className="text-slate-500"><td className="td" colSpan={3}>Weighted ({o.probability}%)</td><td className="td text-right tabular-nums">{formatINR((o.amount * o.probability) / 100)}</td></tr>
                </tbody>
              </table>
            </div>
          </Section>
          <Section title="Details">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Stage" value={o.stage} />
              <Field label="Academic year" value={o.academicYear} />
              <Field label="Expected close" value={formatDate(o.expectedCloseDate)} />
              <Field label="Created" value={formatDate(o.createdAt)} />
              <Field label="Closed" value={formatDate(o.closedAt)} />
              <Field label="Lost reason" value={o.lostReason} />
              <div className="sm:col-span-3"><Field label="Notes & stage log" value={o.notes && <span className="whitespace-pre-line">{o.notes}</span>} /></div>
            </dl>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Approval">
            <span className={`badge ${APPROVAL_STYLE[o.approvalStatus]}`}>{o.approvalStatus}</span>
            {o.approver && <p className="mt-2 text-xs text-slate-500">{o.approvalStatus} by {o.approver.name} · {formatDateTime(o.approvedAt)}</p>}
            {o.approvalComment && <p className="mt-1 text-sm">{o.approvalComment}</p>}
            {o.approvalStatus === "Not Required" && <p className="mt-2 text-xs text-slate-500">Deals of {formatINR(threshold)} or more need approval.</p>}
            {canApprove && (
              <div className="mt-3">
                <ActionForm action={decideApproval} submitLabel="Submit decision" resetOnSuccess={false}>
                  <input type="hidden" name="id" value={o.id} />
                  <div className="flex gap-2">
                    <label className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50"><input type="radio" name="decision" value="Approved" required className="sr-only" />Approve</label>
                    <label className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm has-[:checked]:border-rose-500 has-[:checked]:bg-rose-50"><input type="radio" name="decision" value="Rejected" className="sr-only" />Reject</label>
                  </div>
                  <textarea name="comment" rows={2} className="input" placeholder="Comments (required to reject)" />
                </ActionForm>
              </div>
            )}
          </Section>
          {editable && !closed && (
            <Section title="Move stage">
              <ActionForm action={updateOppStage} submitLabel="Update stage" resetOnSuccess>
                <input type="hidden" name="id" value={o.id} />
                <SearchSelect name="stage" className="input" defaultValue="" required>
                  <option value="" disabled>New stage…</option>
                  {OPP_STAGES.filter((s) => s.name !== o.stage).map((s) => (
                    <option key={s.name} value={s.name} disabled={blocked && stageNeedsApproval(s.name)}>
                      {s.name}{blocked && stageNeedsApproval(s.name) ? " (needs approval)" : ""}
                    </option>
                  ))}
                </SearchSelect>
                <SearchSelect name="lostReason" className="input" defaultValue="">
                  <option value="">Lost reason (if lost)…</option>
                  {LOST_REASONS.map((r) => <option key={r}>{r}</option>)}
                </SearchSelect>
                <textarea name="remarks" rows={2} className="input" placeholder="Remarks" required />
              </ActionForm>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
