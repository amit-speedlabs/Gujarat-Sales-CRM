import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, pickPhotos, tooLarge } from "@/lib/upload-limits";

const photo = (name: string, size = 300_000, type = "image/jpeg") => ({ name, size, type });

describe("upload limits", () => {
  it("photos must be under 5 MB", () => {
    expect(tooLarge(5 * 1024 * 1024 - 1)).toBe(false);
    expect(tooLarge(5 * 1024 * 1024)).toBe(true);
  });

  it("accepts photos up to the limit and explains the rest", () => {
    const r = pickPhotos(4, [photo("a"), photo("b"), photo("c")]);
    expect(r.accepted.map((f) => f.name)).toEqual(["a", "b"]);
    expect(r.errors).toEqual(["You can add up to 6 photos."]);
  });

  it("rejects big files and non-photos but keeps the good ones", () => {
    const r = pickPhotos(0, [photo("big", MAX_UPLOAD_BYTES), photo("doc.pdf", 1000, "application/pdf"), photo("ok")]);
    expect(r.accepted.map((f) => f.name)).toEqual(["ok"]);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toContain("5 MB");
  });
});
