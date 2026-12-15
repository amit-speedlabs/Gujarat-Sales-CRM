"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { canEditProspect, canViewProspect } from "@/lib/scope";
import { str } from "@/lib/format";
import { STAGE_FOR } from "@/lib/constants";
import {
  LOST_REASONS, OPP_STAGE_NAMES, approvalNeeded, lineAmount, stageNeedsApproval, stageProbability, totalAmount, type LineInput,
} from "@/lib/opportunity";
import { cleanCounts, totalStudents, validateWon, wonRowsFor } from "@/lib/won-details";
import { advanceStage } from "./stage";
import { getApprovalThreshold } from "./settings";
import { nextOppId } from "./crm-id";
import { getEditableProspect } from "./queries";

type State = { error?: string; ok?: boolean; message?: string };

function parseLines(raw: FormDataEntryValue | null): LineInput[] | null {
  try {
    const lines = JSON.parse(String(raw ?? "[]")) as LineInput[];
    return lines.filter((l) => l.programmeId).map((l) => ({
      programmeId: String(l.programmeId),
      students: l.students ? Math.max(0, Math.round(Number(l.students))) : null,
      pricePerUnit: l.pricePerUnit ? Math.max(0, Number(l.pricePerUnit)) : null,
      amount: l.amount ? Math.max(0, Number(l.amount)) : null,
    }));
  } catch {
    return null;
  }
}

/** Read the Won form fields (won_<key>, signedValue) for this account type. */
function parseWon(fd: FormData, accountType: string) {
  const raw: Record<string, unknown> = {};
  for (const r of wonRowsFor(accountType)) raw[r.key] = fd.get(`won_${r.key}`);
  const counts = cleanCounts(raw, accountType);
  const v = Number(fd.get("signedValue"));
  const value = Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  return { counts, value, error: validateWon(counts, value) };
}

async function loadOpp(id: string) {
  const scope = await getScope();
  const o = await prisma.opportunity.findUnique({ where: { id }, include: { prospect: true } });
  if (!o) return null;
  const visible = scope.teamIds.includes(o.ownerId) || canViewProspect(scope.scopeUser, scope.teamIds, o.prospect);
  const editable = (scope.teamIds.includes(o.ownerId) || can(scope.user.role, "prospects.viewAll")) &&
    canEditProspect(scope.scopeUser, scope.teamIds, o.prospect);
  return { ...scope, opp: o, visible, editable };
}

export async function saveOpportunity(_prev: State | undefined, fd: FormData): Promise<State> {
  const id = str(fd.get("id"));
  const name = str(fd.get("name"));
  const lines = parseLines(fd.get("lines"));
  if (!lines) return { error: "Could not read the programme lines." };
  if (!lines.length) return { error: "Add at least one programme with its value." };
  const amount = totalAmount(lines);
  const threshold = await getApprovalThreshold();
  const expected = str(fd.get("expectedCloseDate"));
  const common = {
    academicYear: str(fd.get("academicYear")),
    expectedCloseDate: expected ? new Date(expected) : null,
    notes: str(fd.get("notes")),
    amount,
  };
  const lineRows = lines.map((l) => ({ ...l, amount: lineAmount(l) }));

  if (id) {
    const ctx = await loadOpp(id);
    if (!ctx?.editable) return { error: "You cannot edit this opportunity." };
    const o = ctx.opp;
    if (!OPP_STAGE_NAMES.includes(o.stage) || o.stage === "Won" || o.stage === "Lost") return { error: "Closed opportunities cannot be edited." };
    // A value change re-opens approval for high-value deals.
    let approvalStatus = o.approvalStatus;
    if (!approvalNeeded(amount, threshold)) approvalStatus = "Not Required";
    else if (amount !== o.amount || o.approvalStatus === "Not Required") approvalStatus = "Pending";
    await prisma.$transaction(async (tx) => {
      await tx.opportunity.update({
        where: { id }, data: { ...common, name: name ?? o.name, approvalStatus, ...(approvalStatus === "Pending" && approvalStatus !== o.approvalStatus ? { approverId: null, approvedAt: null, approvalComment: null } : {}) },
      });
      await tx.opportunityLine.deleteMany({ where: { opportunityId: id } });
      await tx.opportunityLine.createMany({ data: lineRows.map((l) => ({ ...l, opportunityId: id })) });
      await audit(tx, ctx.user.id, "update", "Opportunity", id, { amount, approvalStatus });
    });
    revalidatePath(`/opportunities/${id}`);
    redirect(`/opportunities/${id}`);
  }

  const prospectId = str(fd.get("prospectId"));
  if (!prospectId) return { error: "Choose a school or institute." };
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot create opportunities for this school or institute." };
  let ownerId = str(fd.get("ownerId")) ?? ctx.prospect.assignedToId ?? ctx.user.id;
  if (ownerId !== ctx.user.id && !(can(ctx.user.role, "prospects.assign") && ctx.teamIds.includes(ownerId)) && ownerId !== ctx.prospect.assignedToId) ownerId = ctx.user.id;

  const created = await prisma.$transaction(async (tx) => {
    const oppId = await nextOppId(tx);
    const o = await tx.opportunity.create({
      data: {
        ...common, oppId, prospectId, ownerId, createdById: ctx.user.id,
        name: name ?? `${ctx.prospect.schoolName} ${common.academicYear ?? ""}`.trim(),
        stage: "Qualification", probability: stageProbability("Qualification"),
        approvalStatus: approvalNeeded(amount, threshold) ? "Pending" : "Not Required",
        lines: { create: lineRows },
      },
    });
    // Keep the school's interested programmes in sync with what is being sold.
    for (const l of lines)
      await tx.prospectProgramme.upsert({
        where: { prospectId_programmeId: { prospectId, programmeId: l.programmeId } },
        create: { prospectId, programmeId: l.programmeId }, update: {},
      });
    await advanceStage(tx, prospectId, STAGE_FOR.opportunity, ctx.user.id, `Opportunity ${oppId} created`);
    await audit(tx, ctx.user.id, "create", "Opportunity", o.id, { oppId, amount });
    return o;
  });
  redirect(`/opportunities/${created.id}`);
}

export async function updateOppStage(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadOpp(String(fd.get("id")));
  if (!ctx?.editable) return { error: "You cannot update this opportunity." };
  const stage = str(fd.get("stage"));
  if (!stage || !OPP_STAGE_NAMES.includes(stage)) return { error: "Choose a stage." };
  const o = ctx.opp;
  if (stage === o.stage) return { error: "Already in that stage." };
  if (o.stage === "Won" || o.stage === "Lost") return { error: "This opportunity is closed." };
  const threshold = await getApprovalThreshold();
  if (stageNeedsApproval(stage) && approvalNeeded(o.amount, threshold) && o.approvalStatus !== "Approved")
    return { error: `Opportunities of ₹${threshold.toLocaleString("en-IN")} or more need manager approval before ${stage}.` };
  const lostReason = str(fd.get("lostReason"));
  if (stage === "Lost" && (!lostReason || !LOST_REASONS.includes(lostReason))) return { error: "Choose why it was lost." };
  let won: ReturnType<typeof parseWon> | null = null;
  if (stage === "Won") {
    won = parseWon(fd, o.prospect.accountType);
    if (won.error) return { error: won.error };
    // A signed value above the approval limit still needs approval, even if the quote was below it.
    if (approvalNeeded(won.value!, threshold) && o.approvalStatus !== "Approved")
      return { error: `The signed value is ₹${threshold.toLocaleString("en-IN")} or more, so it needs manager approval first. Edit the deal value and ask for approval.` };
  }
  const remarks = str(fd.get("remarks"));
  if (!remarks) return { error: "Add remarks for the stage change." };

  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({
      where: { id: o.id },
      data: {
        ...(won ? { wonStudents: JSON.stringify(won.counts), studentsSigned: totalStudents(won.counts), signedValue: won.value, amount: won.value! } : {}),
        stage, probability: stageProbability(stage), closedAt: stage === "Won" || stage === "Lost" ? new Date() : null,
        lostReason: stage === "Lost" ? lostReason : null,
        notes: [o.notes, `[${new Date().toISOString().slice(0, 10)}] ${o.stage} → ${stage}: ${remarks}`].filter(Boolean).join("\n"),
      },
    });
    if (stage === "Won") await advanceStage(tx, o.prospectId, STAGE_FOR.won, ctx.user.id, `Opportunity ${o.oppId} won (${remarks})`);
    await audit(tx, ctx.user.id, "stage", "Opportunity", o.id, { from: o.stage, to: stage, remarks, lostReason, ...(won ? { students: totalStudents(won.counts), signedValue: won.value } : {}) });
  });
  revalidatePath(`/opportunities/${o.id}`);
  return { ok: true, message: `Moved to ${stage}.` };
}

export async function decideApproval(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadOpp(String(fd.get("id")));
  if (!ctx?.visible) return { error: "Opportunity not found." };
  const { user, opp: o, teamIds, scopeUser } = ctx;
  if (!can(user.role, "opportunities.approve")) return { error: "Your role cannot approve opportunities." };
  if (o.ownerId === user.id) return { error: "You cannot approve your own opportunity." };
  const inScope = can(user.role, "prospects.viewAll") || teamIds.includes(o.ownerId) || canViewProspect(scopeUser, teamIds, o.prospect);
  if (!inScope) return { error: "This opportunity is outside your region." };
  if (o.approvalStatus !== "Pending") return { error: "No approval is pending." };
  const decision = String(fd.get("decision"));
  if (decision !== "Approved" && decision !== "Rejected") return { error: "Choose approve or reject." };
  const comment = str(fd.get("comment"));
  if (decision === "Rejected" && !comment) return { error: "Say why it was rejected." };
  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({
      where: { id: o.id },
      data: { approvalStatus: decision, approverId: user.id, approvedAt: new Date(), approvalComment: comment },
    });
    await audit(tx, user.id, decision === "Approved" ? "approve" : "reject", "Opportunity", o.id, { amount: o.amount, comment });
  });
  revalidatePath(`/opportunities/${o.id}`);
  revalidatePath("/opportunities");
  return { ok: true, message: decision === "Approved" ? "Approved." : "Rejected." };
}

/** Add or correct the signed details of a Won deal (also for deals won before these fields existed). */
export async function saveWonDetails(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadOpp(String(fd.get("id")));
  if (!ctx?.editable) return { error: "You cannot update this opportunity." };
  const o = ctx.opp;
  if (o.stage !== "Won") return { error: "Only won deals have signed details." };
  const won = parseWon(fd, o.prospect.accountType);
  if (won.error) return { error: won.error };
  const studentsSigned = totalStudents(won.counts);
  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({
      where: { id: o.id },
      data: { wonStudents: JSON.stringify(won.counts), studentsSigned, signedValue: won.value, amount: won.value! },
    });
    await audit(tx, ctx.user.id, "update", "Opportunity", o.id, { wonDetails: true, students: studentsSigned, signedValue: won.value, previousAmount: o.amount });
  });
  revalidatePath(`/opportunities/${o.id}`);
  revalidatePath(`/prospects/${o.prospectId}`);
  return { ok: true, message: "Signed details saved." };
}
