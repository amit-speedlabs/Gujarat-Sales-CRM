"use client";

// Resize phone photos in the browser before upload: a 4000px camera photo (3–6 MB) becomes a
// ~1600px JPEG of a few hundred KB. Keeps uploads fast on mobile data and under hosting limits.
const MAX_SIDE = 1600;
const QUALITY = 0.8;

// Files that were already resized (e.g. by the photo picker), so a form submit doesn't re-encode them.
const done = new WeakSet<File>();

export async function shrink(file: File): Promise<File> {
  if (done.has(file)) return file;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const out = new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    done.add(out);
    return out;
  } catch {
    return file; // e.g. HEIC on browsers that can't decode it: upload as-is
  }
}

/** Return a copy of the form data with every image file resized. */
export async function compressFormImages(fd: FormData): Promise<FormData> {
  const out = new FormData();
  for (const [k, v] of fd.entries()) {
    if (v instanceof File && v.size > 0 && v.type.startsWith("image/")) out.append(k, await shrink(v));
    else out.append(k, v);
  }
  return out;
}
