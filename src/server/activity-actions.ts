"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { canEditProspect } from "@/lib/scope";
import { num, str } from "@/lib/format";
import { KIND_MEETING, KIND_WORKSHOP } from "@/lib/constants";
import { activityError, isInPerson, outcomeError, stageForActivity } from "@/lib/activity";
import { workshopPlanError, workshopResultError, workshopTitle, PAID } from "@/lib/workshop";
import { parseStages } from "@/lib/nep-stages";
import { advanceStage } from "./stage";
import { saveUploads, validateUpload } from "./storage";
import { MAX_PHOTOS_PER_ENTRY } from "@/lib/upload-limits";
import { getEditableProspect } from "./queries";

// Server actions for the combined "Visits & Meetings" tab (/visits). Records live in the
// Meeting table; `kind` tells a field visit from a meeting.

export type FormState = { error?: string; ok?: boolean; message?: string };

const PATH = "/visits";
/** List page for an activity kind: workshops have their own tab. */
const pathFor = (kind: string) => (kind === KIND_WORKSHOP ? "/workshops" : PATH);

function filesFrom(fd: FormData, ...names: string[]) {
  return names.flatMap((n) => fd.getAll(n)).filter((f): f is File => f instanceof File && f.size > 0);
}

function checkFiles(files: File[]): string | null {
  if (files.filter((f) => f.type.startsWith("image/")).length > MAX_PHOTOS_PER_ENTRY) return `Attach at most ${MAX_PHOTOS_PER_ENTRY} photos.`;
  for (const f of files) {
    const err = validateUpload(f);
    if (err) return err;
  }
  return null;
}

function checkInData(fd: FormData) {
  const at = str(fd.get("checkInAt"));
  return {
    checkInAt: at ? new Date(at) : null,
    checkInLat: num(fd.get("checkInLat")),
    checkInLng: num(fd.get("checkInLng")),
    checkInAcc: num(fd.get("checkInAcc")),
  };
}

/** Optional manual status change, validated. Returns an error string, or the new stage id (or null). */
function manualStage(fd: FormData): { error?: string; stageId?: string; remarks?: string } {
  const stageId = str(fd.get("stageId"));
  const remarks = str(fd.get("stageRemarks"));
  if (stageId && !remarks) return { error: "Add remarks for the status change." };
  return stageId ? { stageId, remarks: remarks! } : {};
}

/** After an outcome is recorded: create the next follow-up, move the stage (manually or automatically). */
async function afterOutcome(
  tx: Prisma.TransactionClient,
  a: { id: string; prospectId: string; ownerId: string; kind: string; title: string },
  fd: FormData,
  ctx: { userId: string; currentStageId: string; metSomeone: boolean; outcome: string },
) {
  const nextAt = str(fd.get("nextFollowUpAt"));
  const nextSteps = str(fd.get("nextSteps"));
  if (nextAt) {
    const f = await tx.followUp.create({
      data: {
        prospectId: a.prospectId, assignedToId: a.ownerId, createdById: ctx.userId,
        type: str(fd.get("nextFollowUpType")) ?? "Call",
        title: nextSteps?.slice(0, 120) ?? `Follow up on ${a.title}`, dueAt: new Date(nextAt),
      },
    });
    await tx.meeting.update({ where: { id: a.id }, data: { followUpId: f.id } });
  }
  const manual = manualStage(fd);
  const label = a.kind === KIND_WORKSHOP ? "workshop" : a.kind === KIND_MEETING ? "meeting" : "visit";
  if (manual.stageId && manual.stageId !== ctx.currentStageId) {
    await tx.prospect.update({ where: { id: a.prospectId }, data: { stageId: manual.stageId, stageChangedAt: new Date() } });
    await tx.statusHistory.create({
      data: { prospectId: a.prospectId, fromStageId: ctx.currentStageId, toStageId: manual.stageId, changedById: ctx.userId, remarks: `${manual.remarks} (during ${label})` },
    });
  } else {
    const target = stageForActivity({ kind: a.kind, status: "Completed", metSomeone: ctx.metSomeone });
    if (target) await advanceStage(tx, a.prospectId, target, ctx.userId, `Auto-updated from ${label}: ${ctx.outcome}`);
  }
}

/** Log a visit or meeting: either done now (with outcome) or scheduled for later. */
export async function createActivity(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const prospectId = str(fd.get("prospectId"));
  if (!prospectId) return { error: "Choose the school or institute." };
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot record visits or meetings for this school or institute." };

  const kind = str(fd.get("kind")) ?? "";
  const mode = str(fd.get("mode")) ?? "In-person";
  const purpose = str(fd.get("purpose")) ?? "";
  const when = str(fd.get("when")) === "later" ? "later" : "now";
  const scheduledAtRaw = str(fd.get("scheduledAt"));
  const outcome = str(fd.get("outcome"));
  const minutes = str(fd.get("minutes"));
  const err = activityError({ kind, mode, purpose, when, scheduledAt: scheduledAtRaw, outcome, notes: minutes });
  if (err) return { error: err };

  const files = when === "now" ? filesFrom(fd, "photos", "files") : [];
  const fileErr = checkFiles(files);
  if (fileErr) return { error: fileErr };
  const manual = when === "now" ? manualStage(fd) : {};
  if (manual.error) return { error: manual.error };

  // Managers can plan for a team member; otherwise you own what you record.
  let ownerId = str(fd.get("ownerId")) ?? ctx.user.id;
  if (ownerId !== ctx.user.id && !(when === "later" && can(ctx.user.role, "prospects.assign") && ctx.teamIds.includes(ownerId))) ownerId = ctx.user.id;

  const personMet = str(fd.get("personMet"));
  const personRole = str(fd.get("personMetRole"));
  const attendees = str(fd.get("attendees")) ?? ([personMet, personRole].filter(Boolean).join(", ") || null);
  const checkIn = when === "now" && isInPerson(mode) ? checkInData(fd) : {};
  const scheduledAt = scheduledAtRaw ? new Date(scheduledAtRaw) : (checkIn as { checkInAt?: Date | null }).checkInAt ?? new Date();

  const a = await prisma.$transaction(async (tx) => {
    const a = await tx.meeting.create({
      data: {
        prospectId, ownerId, createdById: ctx.user.id, kind, mode, meetingType: purpose,
        title: str(fd.get("title")) ?? purpose,
        scheduledAt,
        durationMins: num(fd.get("durationMins")),
        location: str(fd.get("location")),
        attendees,
        agenda: str(fd.get("agenda")),
        ...(when === "now"
          ? { status: "Completed", completedAt: new Date(), outcome, minutes, nextSteps: str(fd.get("nextSteps")), ...checkIn }
          : { status: "Scheduled" }),
      },
    });
    if (when === "now") {
      await saveUploads(tx, files, { prospectId, uploadedById: ctx.user.id, meetingId: a.id });
      await afterOutcome(tx, a, fd, { userId: ctx.user.id, currentStageId: ctx.prospect.stageId, metSomeone: !!attendees, outcome: outcome! });
    } else {
      const target = stageForActivity({ kind, status: "Scheduled", metSomeone: false });
      if (target) await advanceStage(tx, prospectId, target, ctx.user.id, `${kind} scheduled: ${a.title}`);
    }
    return a;
  });
  revalidatePath(PATH);
  revalidatePath(`/prospects/${prospectId}`);
  redirect(`${PATH}/${a.id}?saved=${when === "now" ? "logged" : "scheduled"}`);
}

async function loadActivity(id: string) {
  const scope = await getScope();
  const a = await prisma.meeting.findUnique({ where: { id }, include: { prospect: true } });
  if (!a) return null;
  const mine = a.ownerId === scope.user.id || scope.teamIds.includes(a.ownerId);
  const editable = mine && canEditProspect(scope.scopeUser, scope.teamIds, a.prospect);
  return { ...scope, activity: a, editable };
}

/** Record the outcome of a scheduled visit or meeting. */
export async function completeActivity(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const ctx = await loadActivity(String(fd.get("id")));
  if (!ctx?.editable || ctx.activity.status !== "Scheduled") return { error: "You cannot update this entry." };
  const { activity: a, user } = ctx;
  const outcome = str(fd.get("outcome"));
  const minutes = str(fd.get("minutes"));
  const ws = a.kind === KIND_WORKSHOP ? workshopResult(fd, a.workshopFormat ?? "", a.workshopFee) : null;
  const err = ws ? workshopResultError({ ...ws, outcome }) : outcomeError({ kind: a.kind, outcome, notes: minutes });
  if (err) return { error: err };
  const files = filesFrom(fd, "photos", "files");
  const fileErr = checkFiles(files);
  if (fileErr) return { error: fileErr };
  const manual = manualStage(fd);
  if (manual.error) return { error: manual.error };
  const attendees = str(fd.get("attendees")) ?? a.attendees;
  const checkIn = isInPerson(a.mode) && str(fd.get("checkInAt")) ? checkInData(fd) : {};

  await prisma.$transaction(async (tx) => {
    await tx.meeting.update({
      where: { id: a.id },
      data: {
        status: "Completed", outcome, minutes, nextSteps: str(fd.get("nextSteps")), completedAt: new Date(), attendees, ...checkIn,
        ...(ws ? {
          ...workshopResultData(ws, fd), title: workshopTitle(a.workshopTopic ?? a.meetingType, ws.format),
          // Held earlier than planned: date it on the day it happened so period counts and the daily report pick it up.
          ...(a.scheduledAt > new Date() ? { scheduledAt: new Date() } : {}),
        } : {}),
      },
    });
    await saveUploads(tx, files, { prospectId: a.prospectId, uploadedById: user.id, meetingId: a.id });
    await afterOutcome(tx, a, fd, { userId: user.id, currentStageId: a.prospect.stageId, metSomeone: !!attendees, outcome: outcome! });
  });
  revalidatePath(`${pathFor(a.kind)}/${a.id}`);
  revalidatePath(`/prospects/${a.prospectId}`);
  redirect(`${pathFor(a.kind)}/${a.id}?saved=logged`);
}

export async function addActivityPhotos(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const ctx = await loadActivity(String(fd.get("id")));
  if (!ctx?.editable || ctx.activity.status === "Cancelled") return { error: "You cannot add photos here." };
  const files = filesFrom(fd, "files");
  if (!files.length) return { error: "Take or choose at least one photo." };
  if (files.length > MAX_PHOTOS_PER_ENTRY) return { error: `Add up to ${MAX_PHOTOS_PER_ENTRY} photos at a time.` };
  for (const f of files) {
    if (!f.type.startsWith("image/")) return { error: `${f.name} is not a photo.` };
    const err = validateUpload(f);
    if (err) return { error: err };
  }
  const { activity: a, user } = ctx;
  const n = await prisma.$transaction((tx) => saveUploads(tx, files, { prospectId: a.prospectId, uploadedById: user.id, meetingId: a.id }));
  revalidatePath(`${pathFor(a.kind)}/${a.id}`);
  revalidatePath(`/prospects/${a.prospectId}`);
  return { ok: true, message: n === 1 ? "Photo saved." : `${n} photos saved.` };
}

export async function rescheduleActivity(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const ctx = await loadActivity(String(fd.get("id")));
  if (!ctx?.editable || ctx.activity.status !== "Scheduled") return { error: "This cannot be rescheduled." };
  const at = str(fd.get("scheduledAt"));
  if (!at) return { error: "Choose the new date and time." };
  const reason = str(fd.get("reason"));
  const a = ctx.activity;
  await prisma.meeting.update({
    where: { id: a.id },
    data: {
      scheduledAt: new Date(at),
      agenda: [a.agenda, `Rescheduled from ${a.scheduledAt.toISOString().slice(0, 16)}${reason ? `: ${reason}` : ""}`].filter(Boolean).join("\n"),
    },
  });
  revalidatePath(`${pathFor(a.kind)}/${a.id}`);
  return { ok: true, message: "Rescheduled." };
}

export async function cancelActivity(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const ctx = await loadActivity(String(fd.get("id")));
  if (!ctx?.editable || ctx.activity.status !== "Scheduled") return { error: "This cannot be cancelled." };
  const reason = str(fd.get("reason"));
  if (!reason) return { error: "Give a reason for cancelling." };
  await prisma.meeting.update({ where: { id: ctx.activity.id }, data: { status: "Cancelled", minutes: `Cancelled: ${reason}` } });
  revalidatePath(`${pathFor(ctx.activity.kind)}/${ctx.activity.id}`);
  return { ok: true, message: "Cancelled." };
}

export async function reviewActivity(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const ctx = await loadActivity(String(fd.get("id")));
  if (!ctx) return { error: "Not found." };
  const { user, activity: a, teamIds } = ctx;
  if (!can(user.role, "meetings.review")) return { error: "Your role cannot review visits and meetings." };
  const canSeeAll = can(user.role, "prospects.viewAll");
  if (a.ownerId === user.id || (!canSeeAll && !teamIds.includes(a.ownerId))) return { error: "You can only review your team's entries." };
  if (a.status !== "Completed") return { error: "Only completed entries can be reviewed." };
  const comment = str(fd.get("reviewComment"));
  if (!comment) return { error: "Add review comments." };
  await prisma.meeting.update({ where: { id: a.id }, data: { reviewedById: user.id, reviewedAt: new Date(), reviewComment: comment } });
  revalidatePath(`${pathFor(a.kind)}/${a.id}`);
  revalidatePath(pathFor(a.kind));
  return { ok: true, message: "Review saved." };
}

export async function checkOutActivity(fd: FormData) {
  const { user } = await getScope();
  const id = String(fd.get("id"));
  const a = await prisma.meeting.findUnique({ where: { id } });
  if (!a || a.ownerId !== user.id || !a.checkInAt || a.checkOutAt) return;
  await prisma.meeting.update({
    where: { id },
    data: { checkOutAt: new Date(), checkOutLat: num(fd.get("lat")), checkOutLng: num(fd.get("lng")) },
  });
  revalidatePath(`${pathFor(a.kind)}/${id}`);
}

export async function uploadAttachments(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const prospectId = String(fd.get("prospectId"));
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot upload files to this school." };
  const files = filesFrom(fd, "files");
  if (!files.length) return { error: "Choose at least one file." };
  for (const f of files) {
    const err = validateUpload(f);
    if (err) return { error: err };
  }
  await prisma.$transaction(async (tx) => {
    const n = await saveUploads(tx, files, { prospectId, uploadedById: ctx.user.id, caption: str(fd.get("caption")) });
    await audit(tx, ctx.user.id, "upload", "Prospect", prospectId, { files: n });
  });
  revalidatePath(`/prospects/${prospectId}`);
  return { ok: true };
}

// ---- Robotics & AI workshops ----

/** Result fields of a workshop from the form; the format/fee can be corrected when recording it. */
function workshopResult(fd: FormData, format: string, fee: number | null) {
  const f = str(fd.get("workshopFormat")) ?? format;
  return {
    format: f,
    fee: fd.has("workshopFee") ? num(fd.get("workshopFee")) : fee,
    students: num(fd.get("workshopStudents")),
    teachers: num(fd.get("workshopTeachers")),
    feedback: str(fd.get("workshopFeedback")),
  };
}

function workshopResultData(ws: ReturnType<typeof workshopResult>, fd: FormData) {
  return {
    workshopFormat: ws.format,
    workshopFee: ws.format === PAID ? ws.fee : null,
    workshopStudents: ws.students,
    workshopTeachers: ws.teachers,
    workshopFeedback: ws.feedback,
    ...(fd.has("workshopTrainer") ? { workshopTrainer: str(fd.get("workshopTrainer")) } : {}),
  };
}

/** Schedule a workshop at a school, or log one that already took place. */
export async function createWorkshop(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const prospectId = str(fd.get("prospectId"));
  if (!prospectId) return { error: "Choose the school or institute." };
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot record workshops for this school or institute." };

  const topic = str(fd.get("workshopTopic")) ?? "";
  const format = str(fd.get("workshopFormat")) ?? "";
  const mode = str(fd.get("mode")) ?? "In-person";
  const when = str(fd.get("when")) === "later" ? "later" : "now";
  const scheduledAtRaw = str(fd.get("scheduledAt"));
  const fee = num(fd.get("workshopFee"));
  const planErr = workshopPlanError({ topic, format, mode, fee, when, scheduledAt: scheduledAtRaw });
  if (planErr) return { error: planErr };
  const outcome = str(fd.get("outcome"));
  const ws = workshopResult(fd, format, fee);
  if (when === "now") {
    const err = workshopResultError({ ...ws, outcome });
    if (err) return { error: err };
  }
  const files = when === "now" ? filesFrom(fd, "photos", "files") : [];
  const fileErr = checkFiles(files);
  if (fileErr) return { error: fileErr };
  const manual = when === "now" ? manualStage(fd) : {};
  if (manual.error) return { error: manual.error };

  let ownerId = str(fd.get("ownerId")) ?? ctx.user.id;
  if (ownerId !== ctx.user.id && !(when === "later" && can(ctx.user.role, "prospects.assign") && ctx.teamIds.includes(ownerId))) ownerId = ctx.user.id;

  const attendees = str(fd.get("attendees"));
  const checkIn = when === "now" && isInPerson(mode) ? checkInData(fd) : {};
  const scheduledAt = scheduledAtRaw ? new Date(scheduledAtRaw) : (checkIn as { checkInAt?: Date | null }).checkInAt ?? new Date();
  const grades = parseStages(fd.getAll("workshopGrades").map(String).join(",")).join(",") || null;

  const a = await prisma.$transaction(async (tx) => {
    const a = await tx.meeting.create({
      data: {
        prospectId, ownerId, createdById: ctx.user.id, kind: KIND_WORKSHOP, mode, meetingType: topic,
        title: workshopTitle(topic, format),
        scheduledAt,
        durationMins: num(fd.get("durationMins")),
        location: str(fd.get("location")),
        attendees,
        agenda: str(fd.get("agenda")),
        workshopTopic: topic, workshopFormat: format, workshopFee: format === PAID ? fee : null,
        workshopGrades: grades, workshopTrainer: str(fd.get("workshopTrainer")),
        workshopStudents: ws.students, workshopTeachers: ws.teachers,
        ...(when === "now"
          ? { status: "Completed", completedAt: new Date(), outcome, minutes: str(fd.get("minutes")), nextSteps: str(fd.get("nextSteps")), workshopFeedback: ws.feedback, ...checkIn }
          : { status: "Scheduled" }),
      },
    });
    if (when === "now") {
      await saveUploads(tx, files, { prospectId, uploadedById: ctx.user.id, meetingId: a.id });
      await afterOutcome(tx, a, fd, { userId: ctx.user.id, currentStageId: ctx.prospect.stageId, metSomeone: true, outcome: outcome! });
    } else {
      const target = stageForActivity({ kind: KIND_WORKSHOP, status: "Scheduled", metSomeone: false });
      if (target) await advanceStage(tx, prospectId, target, ctx.user.id, `Workshop scheduled: ${a.title}`);
    }
    return a;
  });
  revalidatePath("/workshops");
  revalidatePath(`/prospects/${prospectId}`);
  redirect(`/workshops/${a.id}?saved=${when === "now" ? "logged" : "scheduled"}`);
}
