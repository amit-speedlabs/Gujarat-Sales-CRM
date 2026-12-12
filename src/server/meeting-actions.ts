"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { can } from "@/lib/roles";
import { canEditProspect } from "@/lib/scope";
import { num, str } from "@/lib/format";
import { MEETING_MODES, MEETING_OUTCOMES, MEETING_TYPES, STAGE_FOR } from "@/lib/constants";
import { advanceStage } from "./stage";
import { saveUploads, validateUpload } from "./storage";
import { MAX_PHOTOS_PER_ENTRY } from "@/lib/upload-limits";
import { getEditableProspect } from "./queries";

type State = { error?: string; ok?: boolean; message?: string };

export async function scheduleMeeting(_prev: State | undefined, fd: FormData): Promise<State> {
  const prospectId = str(fd.get("prospectId"));
  if (!prospectId) return { error: "Choose a school." };
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot schedule meetings for this school." };
  const meetingType = str(fd.get("meetingType")) ?? "";
  const mode = str(fd.get("mode")) ?? "In-person";
  const at = str(fd.get("scheduledAt"));
  if (!MEETING_TYPES.includes(meetingType)) return { error: "Choose a meeting type." };
  if (!MEETING_MODES.includes(mode)) return { error: "Choose how the meeting happens." };
  if (!at) return { error: "Choose the date and time." };

  // Managers can schedule for a team member; others own their meetings.
  let ownerId = str(fd.get("ownerId")) ?? ctx.user.id;
  if (ownerId !== ctx.user.id && !(can(ctx.user.role, "prospects.assign") && ctx.teamIds.includes(ownerId))) ownerId = ctx.user.id;

  const m = await prisma.$transaction(async (tx) => {
    const m = await tx.meeting.create({
      data: {
        prospectId, ownerId, createdById: ctx.user.id, meetingType, mode,
        title: str(fd.get("title")) ?? `${meetingType} with ${ctx.prospect.schoolName}`,
        scheduledAt: new Date(at), durationMins: num(fd.get("durationMins")),
        location: str(fd.get("location")), attendees: str(fd.get("attendees")), agenda: str(fd.get("agenda")),
      },
    });
    await advanceStage(tx, prospectId, STAGE_FOR.meetingScheduled, ctx.user.id, `Meeting scheduled: ${m.title}`);
    return m;
  });
  revalidatePath("/meetings");
  revalidatePath(`/prospects/${prospectId}`);
  redirect(`/meetings/${m.id}`);
}

async function loadMeeting(id: string) {
  const scope = await getScope();
  const m = await prisma.meeting.findUnique({ where: { id }, include: { prospect: true } });
  if (!m) return null;
  const mine = m.ownerId === scope.user.id || scope.teamIds.includes(m.ownerId);
  const editable = mine && canEditProspect(scope.scopeUser, scope.teamIds, m.prospect);
  return { ...scope, meeting: m, editable };
}

export async function completeMeeting(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadMeeting(String(fd.get("id")));
  if (!ctx?.editable) return { error: "You cannot update this meeting." };
  const outcome = str(fd.get("outcome"));
  const minutes = str(fd.get("minutes"));
  if (!outcome || !MEETING_OUTCOMES.includes(outcome)) return { error: "Choose the meeting outcome." };
  if (!minutes) return { error: "Add the discussion notes / minutes." };
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.filter((f) => f.type.startsWith("image/")).length > MAX_PHOTOS_PER_ENTRY) return { error: `Attach at most ${MAX_PHOTOS_PER_ENTRY} photos.` };
  for (const f of files) {
    const err = validateUpload(f);
    if (err) return { error: err };
  }
  const nextAt = str(fd.get("nextFollowUpAt"));
  const nextSteps = str(fd.get("nextSteps"));
  const { meeting: m, user } = ctx;
  await prisma.$transaction(async (tx) => {
    await tx.meeting.update({
      where: { id: m.id },
      data: { status: "Completed", outcome, minutes, nextSteps, completedAt: new Date(), attendees: str(fd.get("attendees")) ?? m.attendees },
    });
    await saveUploads(tx, files, { prospectId: m.prospectId, uploadedById: user.id, meetingId: m.id });
    if (nextAt)
      await tx.followUp.create({
        data: {
          prospectId: m.prospectId, assignedToId: m.ownerId, createdById: user.id, type: str(fd.get("nextFollowUpType")) ?? "Call",
          title: nextSteps?.slice(0, 120) ?? `Follow up on ${m.title}`, dueAt: new Date(nextAt),
        },
      });
    await advanceStage(tx, m.prospectId, STAGE_FOR.meetingCompleted, user.id, `Meeting completed: ${outcome}`);
  });
  revalidatePath(`/meetings/${m.id}`);
  revalidatePath(`/prospects/${m.prospectId}`);
  return { ok: true, message: "Meeting outcome saved." };
}

export async function addMeetingPhotos(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadMeeting(String(fd.get("id")));
  if (!ctx?.editable || ctx.meeting.status === "Cancelled") return { error: "You cannot add photos to this meeting." };
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Take or choose at least one photo." };
  if (files.length > MAX_PHOTOS_PER_ENTRY) return { error: `Add up to ${MAX_PHOTOS_PER_ENTRY} photos at a time.` };
  for (const f of files) {
    if (!f.type.startsWith("image/")) return { error: `${f.name} is not a photo.` };
    const err = validateUpload(f);
    if (err) return { error: err };
  }
  const { meeting: m, user } = ctx;
  const n = await prisma.$transaction((tx) => saveUploads(tx, files, { prospectId: m.prospectId, uploadedById: user.id, meetingId: m.id }));
  revalidatePath(`/meetings/${m.id}`);
  revalidatePath(`/prospects/${m.prospectId}`);
  return { ok: true, message: n === 1 ? "Photo saved." : `${n} photos saved.` };
}

export async function rescheduleMeeting(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadMeeting(String(fd.get("id")));
  if (!ctx?.editable || ctx.meeting.status !== "Scheduled") return { error: "This meeting cannot be rescheduled." };
  const at = str(fd.get("scheduledAt"));
  if (!at) return { error: "Choose the new date and time." };
  const reason = str(fd.get("reason"));
  await prisma.meeting.update({
    where: { id: ctx.meeting.id },
    data: {
      scheduledAt: new Date(at),
      agenda: [ctx.meeting.agenda, `Rescheduled from ${ctx.meeting.scheduledAt.toISOString().slice(0, 16)}${reason ? `: ${reason}` : ""}`].filter(Boolean).join("\n"),
    },
  });
  revalidatePath(`/meetings/${ctx.meeting.id}`);
  return { ok: true, message: "Meeting rescheduled." };
}

export async function cancelMeeting(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadMeeting(String(fd.get("id")));
  if (!ctx?.editable || ctx.meeting.status !== "Scheduled") return { error: "This meeting cannot be cancelled." };
  const reason = str(fd.get("reason"));
  if (!reason) return { error: "Give a reason for cancelling." };
  await prisma.meeting.update({ where: { id: ctx.meeting.id }, data: { status: "Cancelled", minutes: `Cancelled: ${reason}` } });
  revalidatePath(`/meetings/${ctx.meeting.id}`);
  return { ok: true, message: "Meeting cancelled." };
}

export async function reviewMeeting(_prev: State | undefined, fd: FormData): Promise<State> {
  const ctx = await loadMeeting(String(fd.get("id")));
  if (!ctx) return { error: "Meeting not found." };
  const { user, meeting: m, teamIds } = ctx;
  if (!can(user.role, "meetings.review")) return { error: "Your role cannot review meetings." };
  const canSeeAll = can(user.role, "prospects.viewAll");
  if (m.ownerId === user.id || (!canSeeAll && !teamIds.includes(m.ownerId))) return { error: "You can only review your team's meetings." };
  if (m.status !== "Completed") return { error: "Only completed meetings can be reviewed." };
  const comment = str(fd.get("reviewComment"));
  if (!comment) return { error: "Add review comments." };
  await prisma.meeting.update({ where: { id: m.id }, data: { reviewedById: user.id, reviewedAt: new Date(), reviewComment: comment } });
  revalidatePath(`/meetings/${m.id}`);
  revalidatePath("/meetings");
  return { ok: true, message: "Review saved." };
}
