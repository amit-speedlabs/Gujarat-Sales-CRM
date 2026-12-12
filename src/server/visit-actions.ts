"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getScope } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num, str } from "@/lib/format";
import { STAGE_FOR, VISIT_TYPES } from "@/lib/constants";
import { advanceStage } from "./stage";
import { saveUploads, validateUpload } from "./storage";
import { MAX_PHOTOS_PER_ENTRY } from "@/lib/upload-limits";
import { getEditableProspect } from "./queries";

export type FormState = { error?: string; ok?: boolean };

export async function createVisit(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const prospectId = str(fd.get("prospectId"));
  if (!prospectId) return { error: "Choose the school you visited." };
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot log visits for this school." };

  const visitType = str(fd.get("visitType")) ?? "Follow-up Visit";
  if (!VISIT_TYPES.includes(visitType)) return { error: "Choose a visit type." };
  const outcome = str(fd.get("outcome"));
  if (!outcome) return { error: "Record the outcome of the visit." };
  const checkInAt = str(fd.get("checkInAt"));
  const visitDate = str(fd.get("visitDate"));
  const nextFollowUpAt = str(fd.get("nextFollowUpAt"));
  const nextSteps = str(fd.get("nextSteps"));
  const personMet = str(fd.get("personMet"));

  const photos = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (photos.length > MAX_PHOTOS_PER_ENTRY) return { error: `Attach at most ${MAX_PHOTOS_PER_ENTRY} photos per visit.` };
  for (const f of photos) {
    const err = validateUpload(f);
    if (err) return { error: err };
  }

  const stageId = str(fd.get("stageId"));
  const stageRemarks = str(fd.get("stageRemarks"));
  if (stageId && !stageRemarks) return { error: "Add remarks for the status change." };

  const visit = await prisma.$transaction(async (tx) => {
    const v = await tx.visit.create({
      data: {
        prospectId,
        userId: ctx.user.id,
        visitDate: visitDate ? new Date(visitDate) : checkInAt ? new Date(checkInAt) : new Date(),
        visitType,
        purpose: str(fd.get("purpose")),
        checkInAt: checkInAt ? new Date(checkInAt) : null,
        checkInLat: num(fd.get("checkInLat")),
        checkInLng: num(fd.get("checkInLng")),
        checkInAcc: num(fd.get("checkInAcc")),
        personMet,
        personMetRole: str(fd.get("personMetRole")),
        outcome,
        notes: str(fd.get("notes")),
        nextSteps,
      },
    });
    if (nextFollowUpAt) {
      const f = await tx.followUp.create({
        data: {
          prospectId, assignedToId: ctx.user.id, createdById: ctx.user.id,
          type: str(fd.get("nextFollowUpType")) ?? "Call",
          title: nextSteps ? nextSteps.slice(0, 120) : `Follow up after ${visitType.toLowerCase()}`,
          dueAt: new Date(nextFollowUpAt),
        },
      });
      await tx.visit.update({ where: { id: v.id }, data: { followUpId: f.id } });
    }
    await saveUploads(tx, photos, { prospectId, uploadedById: ctx.user.id, visitId: v.id });

    if (stageId && stageId !== ctx.prospect.stageId) {
      await tx.prospect.update({ where: { id: prospectId }, data: { stageId, stageChangedAt: new Date() } });
      await tx.statusHistory.create({
        data: { prospectId, fromStageId: ctx.prospect.stageId, toStageId: stageId, changedById: ctx.user.id, remarks: `${stageRemarks} (during visit)` },
      });
    } else {
      // Meeting someone at the school counts as "Connected"; otherwise "Contact Attempted".
      await advanceStage(tx, prospectId, personMet ? STAGE_FOR.connected : STAGE_FOR.visit, ctx.user.id, `Auto-updated from visit: ${outcome}`);
    }
    return v;
  });
  revalidatePath("/visits");
  revalidatePath(`/prospects/${prospectId}`);
  redirect(`/visits/${visit.id}?logged=1`);
}

export async function checkOutVisit(fd: FormData) {
  const { user } = await getScope();
  const id = String(fd.get("id"));
  const v = await prisma.visit.findUnique({ where: { id } });
  if (!v || v.userId !== user.id || v.checkOutAt) return;
  await prisma.visit.update({
    where: { id },
    data: { checkOutAt: new Date(), checkOutLat: num(fd.get("lat")), checkOutLng: num(fd.get("lng")) },
  });
  revalidatePath(`/visits/${id}`);
}

export async function uploadAttachments(_prev: FormState | undefined, fd: FormData): Promise<FormState> {
  const prospectId = String(fd.get("prospectId"));
  const ctx = await getEditableProspect(prospectId);
  if (!ctx) return { error: "You cannot upload files to this school." };
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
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
