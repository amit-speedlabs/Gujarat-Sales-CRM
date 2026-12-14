"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { assignableUserIds, canEditProspect, canViewProspect } from "@/lib/scope";
import { findDuplicates, normaliseName, phoneKey, type DuplicateInput } from "@/lib/duplicates";
import { PRIORITIES, TASK_PRIORITIES } from "@/lib/constants";
import { toStages } from "@/lib/nep-stages";
import { ALL_FACILITIES, parseMapsCoordinates } from "@/lib/school-profile";
import { DELIVERY_MODES, WORDS, accountTypeOf, isCoaching, toExams } from "@/lib/account-type";
import { num, str } from "@/lib/format";
import { nextCrmId } from "./crm-id";
import { checkProspectContacts } from "@/lib/contact-validation";

export type DuplicateView = {
  id: string;
  crmId: string;
  schoolName: string;
  city: string | null;
  pinCode: string | null;
  owner: string | null;
  stage: string;
  score: number;
  level: "strong" | "possible";
  reasons: string[];
  canView: boolean;
};

/** Search all active prospects (not only the user's scope) so duplicates across teams are caught. */
export async function checkDuplicates(input: DuplicateInput, excludeId?: string): Promise<DuplicateView[]> {
  const { scopeUser, teamIds } = await getScope();
  if (!input.schoolName || input.schoolName.trim().length < 3) return [];
  const firstToken = normaliseName(input.schoolName).split(" ")[0] ?? "";
  const or: Prisma.ProspectWhereInput[] = [];
  if (firstToken.length >= 3) or.push({ nameKey: { contains: firstToken } });
  if (phoneKey(input.phone)) or.push({ phoneKey: phoneKey(input.phone) });
  if (input.email) or.push({ email: { equals: input.email.trim(), mode: "insensitive" } });
  if (input.affiliationNo) or.push({ affiliationNo: input.affiliationNo.trim() });
  if (input.pinCode) or.push({ pinCode: input.pinCode.trim() });
  if (!or.length) return [];

  const candidates = await prisma.prospect.findMany({
    where: { isActive: true, OR: or, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    include: { assignedTo: { select: { name: true } }, stage: { select: { name: true } } },
    take: 200,
  });
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return findDuplicates(input, candidates)
    .slice(0, 8)
    .map((m) => {
      const c = byId.get(m.id)!;
      return {
        ...m,
        crmId: c.crmId,
        schoolName: c.schoolName,
        city: c.city,
        pinCode: c.pinCode,
        owner: c.assignedTo?.name ?? null,
        stage: c.stage.name,
        canView: canViewProspect(scopeUser, teamIds, c),
      };
    });
}

export type SaveProspectState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  duplicates?: DuplicateView[];
};

type ContactInput = { name: string; designation?: string; department?: string; phone?: string; email?: string; isDecisionMaker?: boolean };

export async function saveProspect(_prev: SaveProspectState | undefined, formData: FormData): Promise<SaveProspectState> {
  const { user, scopeUser, teamIds } = await getScope();
  const id = str(formData.get("id"));

  const schoolName = str(formData.get("schoolName"));
  const accountType = accountTypeOf(str(formData.get("accountType")));
  const coaching = isCoaching(accountType);
  const fieldErrors: Record<string, string> = {};
  if (!schoolName) fieldErrors.schoolName = `${WORDS[accountType].Noun} name is required`;
  const priority = str(formData.get("priority")) ?? "Warm";
  if (!(PRIORITIES as readonly string[]).includes(priority)) fieldErrors.priority = "Invalid priority";

  let rawContacts: ContactInput[] = [];
  try {
    // Unnamed rows are dropped below; they stay in the list here so error positions match the form.
    rawContacts = (JSON.parse(String(formData.get("contacts") ?? "[]")) as ContactInput[])
      .map((c) => ({
        name: c.name?.trim() ?? "", designation: c.designation?.trim() || undefined, department: c.department?.trim() || undefined,
        phone: c.phone?.trim() || undefined, email: c.email?.trim() || undefined, isDecisionMaker: !!c.isDecisionMaker,
      }));
  } catch {
    return { error: "Could not read the contacts list." };
  }
  // Phones must be Indian mobiles or landlines with STD code; emails must be well formed. Both are saved in one standard format.
  const checked = checkProspectContacts((k) => str(formData.get(k)), rawContacts);
  for (const [k, msg] of Object.entries(checked.errors)) {
    const m = k.match(/^contacts\.(\d+)\./);
    if (!m || rawContacts[Number(m[1])].name) fieldErrors[k] = msg;
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, error: "Please fix the highlighted fields." };
  const contacts = (checked.contacts as ContactInput[]).filter((c) => c.name);
  const cv = checked.values;

  const programmeIds = formData.getAll("programmes").map(String);
  // Board, NEP stages and affiliation are school-only; exams and teaching mode are coaching-only.
  const grades = coaching ? [] : toStages(formData.getAll("grades").map(String)).stages;
  const exams = coaching ? toExams(formData.getAll("exams").map(String)).exams : [];
  const deliveryMode = coaching ? str(formData.get("deliveryMode")) : null;

  // Assignment rules: users without assign rights always own what they create.
  const allUsers = await prisma.user.findMany({ select: { id: true, managerId: true } });
  const allowedAssignees = new Set(assignableUserIds(scopeUser, teamIds, allUsers.map((u) => u.id)));
  let assignedToId = str(formData.get("assignedToId")) ?? user.id;
  if (!allowedAssignees.has(assignedToId)) assignedToId = user.id;
  const reportingManagerId =
    str(formData.get("reportingManagerId")) ?? allUsers.find((u) => u.id === assignedToId)?.managerId ?? null;

  // Coordinates typed in win; otherwise take them from a pasted Google Maps link.
  const mapsUrl = str(formData.get("mapsUrl"));
  const fromLink = parseMapsCoordinates(mapsUrl);
  const lat = num(formData.get("latitude")) ?? fromLink?.lat ?? null;
  const lng = num(formData.get("longitude")) ?? fromLink?.lng ?? null;
  const int = (k: string) => { const n = num(formData.get(k)); return n == null ? null : Math.max(0, Math.round(n)); };
  let feeMin = int("feeMin");
  let feeMax = int("feeMax");
  if (feeMin != null && feeMax != null && feeMin > feeMax) [feeMin, feeMax] = [feeMax, feeMin];
  const establishedYear = int("establishedYear");
  if (establishedYear != null && (establishedYear < 1800 || establishedYear > new Date().getFullYear()))
    return { fieldErrors: { establishedYear: "Enter a year like 1998" }, error: "Please fix the highlighted fields." };
  const data = {
    accountType,
    exams: exams.join(","),
    deliveryMode: deliveryMode && DELIVERY_MODES.includes(deliveryMode) ? deliveryMode : null,
    schoolName: schoolName!,
    nameKey: normaliseName(schoolName!),
    category: coaching ? null : str(formData.get("category")),
    schoolType: str(formData.get("schoolType")),
    website: str(formData.get("website")),
    email: cv.email,
    phone: cv.phone,
    phoneKey: phoneKey(cv.phone),
    address: str(formData.get("address")),
    pinCode: str(formData.get("pinCode")),
    country: str(formData.get("country")) ?? "India",
    state: str(formData.get("state")),
    district: str(formData.get("district")),
    city: str(formData.get("city")),
    area: str(formData.get("area")),
    latitude: lat,
    longitude: lng,
    mapsUrl,
    studentCount: int("studentCount"),
    branchCount: num(formData.get("branchCount")),
    grades: grades.join(","),
    affiliationNo: coaching ? null : str(formData.get("affiliationNo")),
    managementName: str(formData.get("managementName")),
    principalName: str(formData.get("principalName")),
    principalPhone: cv.principalPhone,
    principalEmail: cv.principalEmail,
    coordinatorName: str(formData.get("coordinatorName")),
    coordinatorPhone: cv.coordinatorPhone,
    coordinatorEmail: cv.coordinatorEmail,
    mediumOfInstruction: str(formData.get("mediumOfInstruction")),
    establishedYear,
    teacherCount: int("teacherCount"),
    feeMin,
    feeMax,
    facilities: formData.getAll("facilities").map(String).filter((f) => ALL_FACILITIES.includes(f)).join(","),
    currentPartners: str(formData.get("currentPartners")),
    leadSourceId: str(formData.get("leadSourceId")),
    channelId: str(formData.get("channelId")),
    assignedToId,
    reportingManagerId,
    priority,
    estimatedPotential: num(formData.get("estimatedPotential")),
    remarks: str(formData.get("remarks")),
    programmeOther: str(formData.get("programmeOther")),
  };

  const dupInput: DuplicateInput = {
    schoolName: data.schoolName, city: data.city, pinCode: data.pinCode,
    phone: data.phone, email: data.email, affiliationNo: data.affiliationNo,
  };

  if (id) {
    const existing = await prisma.prospect.findUnique({ where: { id } });
    if (!existing || !canEditProspect(scopeUser, teamIds, existing)) return { error: "You cannot edit this prospect." };
    if (!can(user.role, "prospects.assign")) {
      data.assignedToId = existing.assignedToId ?? user.id;
      data.reportingManagerId = existing.reportingManagerId;
    }
    await prisma.$transaction(async (tx) => {
      await tx.prospect.update({ where: { id }, data });
      await tx.prospectProgramme.deleteMany({ where: { prospectId: id } });
      if (programmeIds.length)
        await tx.prospectProgramme.createMany({ data: programmeIds.map((programmeId) => ({ prospectId: id, programmeId })) });
      await tx.contact.deleteMany({ where: { prospectId: id } });
      if (contacts.length) await tx.contact.createMany({ data: contacts.map((c) => ({ ...c, prospectId: id })) });
      const changed = Object.keys(data).filter(
        (k) => k !== "nameKey" && k !== "phoneKey" && String(existing[k as keyof typeof existing] ?? "") !== String(data[k as keyof typeof data] ?? ""),
      );
      await audit(tx, user.id, "update", "Prospect", id, { changed });
      if (existing.assignedToId !== data.assignedToId)
        await audit(tx, user.id, "reassign", "Prospect", id, { from: existing.assignedToId, to: data.assignedToId });
    });
    revalidatePath(`/prospects/${id}`);
    redirect(`/prospects/${id}`);
  }

  if (!can(user.role, "prospects.create")) return { error: "Your role cannot create prospects." };

  if (formData.get("confirmDuplicate") !== "yes") {
    const duplicates = await checkDuplicates(dupInput);
    if (duplicates.length) return { duplicates, error: "This school may already exist. Review the matches below." };
  }

  const newStage = await prisma.salesStage.findFirst({ where: { isActive: true }, orderBy: { order: "asc" } });
  if (!newStage) return { error: "No sales stages configured. Ask an administrator." };

  const created = await prisma.$transaction(async (tx) => {
    const crmId = await nextCrmId(tx);
    const p = await tx.prospect.create({
      data: {
        ...data,
        crmId,
        createdById: user.id,
        stageId: newStage.id,
        programmes: { create: programmeIds.map((programmeId) => ({ programmeId })) },
        contacts: { create: contacts },
      },
    });
    await tx.statusHistory.create({
      data: { prospectId: p.id, toStageId: newStage.id, changedById: user.id, remarks: "Prospect created" },
    });
    await audit(tx, user.id, "create", "Prospect", p.id, {
      crmId, duplicateWarningOverridden: formData.get("confirmDuplicate") === "yes",
    });
    return p;
  });
  redirect(`/prospects/${created.id}`);
}

export type SimpleState = { error?: string; ok?: boolean };

async function loadEditable(prospectId: string) {
  const scope = await getScope();
  const p = await prisma.prospect.findUnique({ where: { id: prospectId } });
  if (!p || !canEditProspect(scope.scopeUser, scope.teamIds, p)) return null;
  return { ...scope, prospect: p };
}

export async function changeStatus(_prev: SimpleState | undefined, formData: FormData): Promise<SimpleState> {
  const prospectId = String(formData.get("prospectId"));
  const stageId = str(formData.get("stageId"));
  const remarks = str(formData.get("remarks"));
  if (!stageId) return { error: "Choose the new status." };
  if (!remarks) return { error: "Add a reason or remarks for this change." };
  const ctx = await loadEditable(prospectId);
  if (!ctx) return { error: "You cannot update this prospect." };
  if (ctx.prospect.stageId === stageId) return { error: "The prospect is already in that status." };
  const stage = await prisma.salesStage.findUnique({ where: { id: stageId } });
  if (!stage || !stage.isActive) return { error: "That status is not available." };

  await prisma.$transaction([
    prisma.prospect.update({ where: { id: prospectId }, data: { stageId, stageChangedAt: new Date() } }),
    prisma.statusHistory.create({
      data: { prospectId, fromStageId: ctx.prospect.stageId, toStageId: stageId, changedById: ctx.user.id, remarks },
    }),
  ]);
  revalidatePath(`/prospects/${prospectId}`);
  return { ok: true };
}

export async function reassignProspect(_prev: SimpleState | undefined, formData: FormData): Promise<SimpleState> {
  const prospectId = String(formData.get("prospectId"));
  const assignedToId = str(formData.get("assignedToId"));
  const ctx = await loadEditable(prospectId);
  if (!ctx || !can(ctx.user.role, "prospects.assign")) return { error: "You cannot reassign this prospect." };
  const all = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, managerId: true } });
  if (!assignedToId || !assignableUserIds(ctx.scopeUser, ctx.teamIds, all.map((u) => u.id)).includes(assignedToId))
    return { error: "You can only assign within your team." };
  const managerId = all.find((u) => u.id === assignedToId)?.managerId ?? null;
  await prisma.$transaction(async (tx) => {
    await tx.prospect.update({ where: { id: prospectId }, data: { assignedToId, reportingManagerId: managerId } });
    await audit(tx, ctx.user.id, "reassign", "Prospect", prospectId, { from: ctx.prospect.assignedToId, to: assignedToId, remarks: str(formData.get("remarks")) });
  });
  revalidatePath(`/prospects/${prospectId}`);
  return { ok: true };
}

/**
 * Merge `duplicateId` into `primaryId`. History (status changes, visits & meetings, follow-ups,
 * contacts, programmes) moves to the primary; blank fields on the primary are filled
 * from the duplicate; the duplicate is kept as an inactive record pointing at the primary.
 */
export async function mergeProspects(_prev: SimpleState | undefined, formData: FormData): Promise<SimpleState> {
  const { user } = await getScope();
  if (!can(user.role, "prospects.merge")) return { error: "Your role cannot merge records." };
  const primaryId = String(formData.get("primaryId"));
  const duplicateId = String(formData.get("duplicateId"));
  if (!primaryId || !duplicateId || primaryId === duplicateId) return { error: "Pick two different records." };

  const [primary, dup] = await Promise.all([
    prisma.prospect.findUnique({ where: { id: primaryId }, include: { programmes: true } }),
    prisma.prospect.findUnique({ where: { id: duplicateId }, include: { programmes: true } }),
  ]);
  if (!primary || !dup || !primary.isActive || !dup.isActive) return { error: "Both records must be active." };

  const fillable = [
    "category", "schoolType", "website", "email", "phone", "phoneKey", "address", "pinCode", "state", "district",
    "city", "area", "latitude", "longitude", "mapsUrl", "studentCount", "branchCount", "affiliationNo",
    "managementName", "principalName", "principalPhone", "principalEmail", "coordinatorName", "coordinatorPhone",
    "coordinatorEmail", "mediumOfInstruction", "establishedYear", "teacherCount", "feeMin", "feeMax", "currentPartners",
    "leadSourceId", "channelId", "assignedToId", "reportingManagerId", "estimatedPotential",
    "programmeOther", "deliveryMode",
  ] as const;
  const fill: Record<string, unknown> = {};
  const filled: string[] = [];
  for (const f of fillable) {
    if ((primary[f] === null || primary[f] === "") && dup[f] !== null && dup[f] !== "") {
      fill[f] = dup[f];
      filled.push(f);
    }
  }
  if (!primary.grades && dup.grades) fill.grades = dup.grades;
  if (!primary.exams && dup.exams) fill.exams = dup.exams;
  if (dup.facilities) fill.facilities = [...new Set([...primary.facilities.split(","), ...dup.facilities.split(",")].filter(Boolean))].join(",");
  if (dup.remarks)
    fill.remarks = [primary.remarks, `[Merged from ${dup.crmId}] ${dup.remarks}`].filter(Boolean).join("\n");

  const existingProgs = new Set(primary.programmes.map((p) => p.programmeId));
  const newProgs = dup.programmes.filter((p) => !existingProgs.has(p.programmeId)).map((p) => p.programmeId);

  await prisma.$transaction(async (tx) => {
    await tx.prospect.update({ where: { id: primaryId }, data: fill });
    if (newProgs.length)
      await tx.prospectProgramme.createMany({ data: newProgs.map((programmeId) => ({ prospectId: primaryId, programmeId })) });
    const moved = {
      statusHistory: (await tx.statusHistory.updateMany({ where: { prospectId: duplicateId }, data: { prospectId: primaryId } })).count,
      visitsAndMeetings: (await tx.meeting.updateMany({ where: { prospectId: duplicateId }, data: { prospectId: primaryId } })).count,
      followUps: (await tx.followUp.updateMany({ where: { prospectId: duplicateId }, data: { prospectId: primaryId } })).count,
      contacts: (await tx.contact.updateMany({ where: { prospectId: duplicateId }, data: { prospectId: primaryId } })).count,
    };
    await tx.prospect.update({ where: { id: duplicateId }, data: { isActive: false, mergedIntoId: primaryId } });
    await tx.statusHistory.create({
      data: {
        prospectId: primaryId, fromStageId: primary.stageId, toStageId: primary.stageId, changedById: user.id,
        remarks: `Merged duplicate ${dup.crmId} (${dup.schoolName}) into this record`,
      },
    });
    await audit(tx, user.id, "merge", "Prospect", primaryId, { duplicateId, duplicateCrmId: dup.crmId, filled, moved, programmesAdded: newProgs.length });
  });
  revalidatePath(`/prospects/${primaryId}`);
  redirect(`/prospects/${primaryId}?merged=${dup.crmId}`);
}

export async function addFollowUp(_prev: SimpleState | undefined, formData: FormData): Promise<SimpleState> {
  const prospectId = String(formData.get("prospectId") ?? "");
  const ctx = await loadEditable(prospectId);
  if (!ctx) return { error: "Choose a school you can work on." };
  const title = str(formData.get("title"));
  const due = str(formData.get("dueAt"));
  if (!title || !due) return { error: "Title and due date are required." };
  // Managers may assign the task to anyone in their team; others get it themselves
  // (or the school's owner when adding from the school page).
  let assignedToId = str(formData.get("assignedToId")) ?? ctx.prospect.assignedToId ?? ctx.user.id;
  if (assignedToId !== ctx.user.id && assignedToId !== ctx.prospect.assignedToId &&
      !(can(ctx.user.role, "prospects.assign") && ctx.teamIds.includes(assignedToId))) assignedToId = ctx.user.id;
  const priority = str(formData.get("priority")) ?? "Normal";
  await prisma.followUp.create({
    data: {
      prospectId, title, priority: TASK_PRIORITIES.includes(priority) ? priority : "Normal",
      type: str(formData.get("type")) ?? "Call",
      notes: str(formData.get("notes")),
      dueAt: new Date(due),
      assignedToId,
      createdById: ctx.user.id,
    },
  });
  revalidatePath(`/prospects/${prospectId}`);
  revalidatePath("/followups");
  return { ok: true };
}

export async function rescheduleFollowUp(_prev: SimpleState | undefined, formData: FormData): Promise<SimpleState> {
  const { scopeUser, teamIds } = await getScope();
  const id = String(formData.get("id"));
  const due = str(formData.get("dueAt"));
  if (!due) return { error: "Pick a new date." };
  const f = await prisma.followUp.findUnique({ where: { id }, include: { prospect: true } });
  if (!f || f.status !== "Open" || !canEditProspect(scopeUser, teamIds, f.prospect)) return { error: "Cannot reschedule this task." };
  const note = str(formData.get("note"));
  await prisma.followUp.update({
    where: { id },
    data: { dueAt: new Date(due), notes: [f.notes, `Rescheduled from ${f.dueAt.toISOString().slice(0, 16)}${note ? `: ${note}` : ""}`].filter(Boolean).join("\n") },
  });
  revalidatePath("/followups");
  return { ok: true };
}

export async function setFollowUpStatus(formData: FormData) {
  const { scopeUser, teamIds } = await getScope();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  if (!["Open", "Done", "Cancelled"].includes(status)) return;
  const f = await prisma.followUp.findUnique({ where: { id }, include: { prospect: true } });
  if (!f || !canEditProspect(scopeUser, teamIds, f.prospect)) return;
  await prisma.followUp.update({ where: { id }, data: { status, completedAt: status === "Done" ? new Date() : null } });
  revalidatePath("/followups");
  revalidatePath(`/prospects/${f.prospectId}`);
}
