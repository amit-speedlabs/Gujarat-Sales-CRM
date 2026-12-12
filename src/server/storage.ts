import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

// Files are stored in Postgres (AttachmentData) so the app runs on serverless hosting with no
// disk. Photos are resized in the browser before upload, so they are typically 200–500 KB.
import { MAX_UPLOAD_LABEL, tooLarge } from "@/lib/upload-limits";

export { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
const ALLOWED = /^(image\/(jpeg|png|webp|heic|heif|gif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application\/vnd\.ms-(excel|powerpoint))$/;

export function validateUpload(file: File): string | null {
  if (file.size === 0) return null;
  if (tooLarge(file.size)) return `${file.name} must be smaller than ${MAX_UPLOAD_LABEL}.`;
  if (!ALLOWED.test(file.type)) return `${file.name}: only photos, PDF and Office files are allowed.`;
  return null;
}

export async function saveUploads(
  tx: Prisma.TransactionClient,
  files: File[],
  meta: { prospectId: string; uploadedById: string; visitId?: string; meetingId?: string; caption?: string | null },
): Promise<number> {
  let n = 0;
  for (const file of files) {
    if (!file || file.size === 0) continue;
    await tx.attachment.create({
      data: {
        ...meta,
        fileName: file.name.slice(0, 200),
        mimeType: file.type,
        size: file.size,
        blob: { create: { data: Buffer.from(await file.arrayBuffer()) } },
      },
    });
    n++;
  }
  return n;
}

export async function readUpload(attachmentId: string): Promise<Buffer | null> {
  const row = await prisma.attachmentData.findUnique({ where: { attachmentId } });
  return row ? Buffer.from(row.data) : null;
}
