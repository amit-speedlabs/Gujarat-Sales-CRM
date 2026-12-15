import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { canEditProspect, canViewProspect } from "@/lib/scope";
import { APPROVAL_STYLE, OPP_STAGES, approvalNeeded, stageNeedsApproval } from "@/lib/opportunity";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { decideApproval, saveWonDetails } from "@/server/opportunity-actions";
import { getApprovalThreshold } from "@/server/settings";
import { OppStageForm } from "@/components/OppStageForm";
import { WonDetailsFields } from "@/components/WonDetailsFields";
import { avgPerStudent, byNepStage, countRows, parseCounts, suggestedKeys } from "@/lib/won-details";
import { isCoaching } from "@/lib/account-type";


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
  const quoted = o.lines.reduce((a, l) => a + l.amount, 0);
  const counts = parseCounts(o.wonStudents);
  const coaching = isCoaching(o.prospect.accountType);
  const suggested = suggestedKeys(o.prospect.accountType, o.prospect.grades, o.prospect.exams);
  const avg = avgPerStudent(o.signedValue, o.studentsSigned);
  const stageRows = byNepStage(counts);
  const canApprove = can(user.role, "opportunities.approve") && o.ownerId !== user.id && o.approvalStatus === "Pending";

  return (
    <>
      <PageHeader title={o.name} subtitle={`${o.oppId} · ${o.prospect.schoolName} · ${o.owner.name}`}
        actions={<>
          <Link href={`/prospects/${o.prospectId}`} className="btn-secondary">Open record</Link>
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
          {o.stage === "Won" && (
            <Section title="Signed deal">
              {o.studentsSigned ? (
                <>
                  <div className="mb-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-emerald-50 p-2"><p className="text-xs text-slate-500">Students</p><p className="text-lg font-semibold tabular-nums">{o.studentsSigned.toLocaleString("en-IN")}</p></div>
                    <div className="rounded-lg bg-emerald-50 p-2"><p className="text-xs text-slate-500">Deal value</p><p className="text-lg font-semibold tabular-nums">{formatINR(o.signedValue ?? o.amount)}</p></div>
                    <div className="rounded-lg bg-emerald-50 p-2"><p className="text-xs text-slate-500">Per student</p><p className="text-lg font-semibold tabular-nums">{avg ? formatINR(avg) : "—"}</p></div>
                  </div>
                  <div className="scroll-x overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead><tr><th className="th">{coaching ? "Course / batch" : "Grade"}</th><th className="th text-right">Students</th><th className="th text-right">Share</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {countRows(counts, o.prospect.accountType).map((r) => (
                          <tr key={r.key}><td className="td">{r.label}</td><td className="td text-right tabular-nums">{r.students.toLocaleString("en-IN")}</td><td className="td text-right tabular-nums text-slate-500">{Math.round((r.students / o.studentsSigned!) * 100)}%</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!coaching && stageRows.length > 1 && (
                    <p className="mt-3 text-xs text-slate-500">By NEP stage: {stageRows.map((r) => `${r.label} ${r.students.toLocaleString("en-IN")}`).join(" · ")}</p>
                  )}
                  {quoted > 0 && Math.round(quoted) !== Math.round(o.signedValue ?? o.amount) && <p className="mt-1 text-xs text-slate-500">Quoted {formatINR(quoted)} before signing.</p>}
                </>
              ) : (
                <p className="text-sm text-amber-700">Students signed and the final deal value were not recorded for this deal.{editable ? " Add them below." : ""}</p>
              )}
              {editable && (
                <details className="mt-4" open={!o.studentsSigned}>
                  <summary className="cursor-pointer text-sm font-medium text-brand-600">{o.studentsSigned ? "Edit signed details" : "Add signed details"}</summary>
                  <div className="mt-3">
                    <ActionForm action={saveWonDetails} submitLabel="Save signed details" resetOnSuccess={false}>
                      <input type="hidden" name="id" value={o.id} />
                      <WonDetailsFields accountType={o.prospect.accountType} suggested={suggested} initialCounts={counts} initialValue={o.signedValue ?? o.amount} quotedAmount={quoted} />
                    </ActionForm>
                  </div>
                </details>
              )}
            </Section>
          )}
          <Section title={o.stage === "Won" ? "Programmes quoted" : "Programmes & value"}>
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
                  <tr className="font-semibold"><td className="td" colSpan={3}>Total</td><td className="td text-right tabular-nums">{formatINR(closed ? quoted : o.amount)}</td></tr>
                  {!closed && <tr className="text-slate-500"><td className="td" colSpan={3}>Weighted ({o.probability}%)</td><td className="td text-right tabular-nums">{formatINR((o.amount * o.probability) / 100)}</td></tr>}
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
              <OppStageForm
                id={o.id} accountType={o.prospect.accountType} suggested={suggested} quotedAmount={o.amount}
                stages={OPP_STAGES.filter((s) => s.name !== o.stage).map((s) => ({ name: s.name, disabled: blocked && stageNeedsApproval(s.name), note: blocked && stageNeedsApproval(s.name) ? "needs approval" : undefined }))}
              />
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
