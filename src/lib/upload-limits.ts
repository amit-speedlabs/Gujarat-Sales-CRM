// Shared by the browser (photo picker) and the server (upload validation).
// Amit asked that each photo be under 5 MB. Photos are resized in the browser first, so a
// normal phone photo ends up at a few hundred KB; the limit only catches files that can't be resized.
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = "5 MB";
export const MAX_PHOTOS_PER_ENTRY = 6;

export function tooLarge(size: number): boolean {
  return size >= MAX_UPLOAD_BYTES;
}

/** Which of the picked files fit, and why the rest were left out. */
export function pickPhotos<T extends { name: string; size: number; type: string }>(
  existing: number,
  picked: T[],
  max = MAX_PHOTOS_PER_ENTRY,
): { accepted: T[]; errors: string[] } {
  const accepted: T[] = [];
  const errors: string[] = [];
  for (const f of picked) {
    if (!f.type.startsWith("image/")) errors.push(`${f.name} is not a photo.`);
    else if (tooLarge(f.size)) errors.push(`${f.name} is ${MAX_UPLOAD_LABEL} or larger. Choose a smaller photo.`);
    else if (existing + accepted.length >= max) {
      errors.push(`You can add up to ${max} photos.`);
      break;
    } else accepted.push(f);
  }
  return { accepted, errors };
}
