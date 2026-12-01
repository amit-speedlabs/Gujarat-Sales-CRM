import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";

// Local-disk storage. Point UPLOAD_DIR at a persistent volume, or swap these two
// functions for S3 / GCS in production.
const ROOT = path.resolve(process.env.UPLOAD_DIR ?? "storage/uploads");

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED = /^(image\/(jpeg|png|webp|heic|heif|gif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application\/vnd\.ms-(excel|powerpoint))$/;

export function validateUpload(file: File): string | null {
  if (file.size === 0) return null;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is larger than 10 MB.`;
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
    const key = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}${path.extname(file.name).toLowerCase().slice(0, 8)}`;
    const full = path.join(ROOT, key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, Buffer.from(await file.arrayBuffer()));
    await tx.attachment.create({
      data: {
        ...meta, fileName: file.name.slice(0, 200), mimeType: file.type, size: file.size, storageKey: key,
      },
    });
    n++;
  }
  return n;
}

export async function readUpload(key: string): Promise<Buffer> {
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Invalid key");
  return readFile(full);
}
