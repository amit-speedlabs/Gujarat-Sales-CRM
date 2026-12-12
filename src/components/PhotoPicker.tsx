"use client";

import { useEffect, useRef, useState } from "react";
import { shrink } from "@/lib/client-image";
import { MAX_PHOTOS_PER_ENTRY, MAX_UPLOAD_LABEL, pickPhotos } from "@/lib/upload-limits";
import { Icon } from "./Icon";

type Item = { file: File; url: string };

/**
 * Two buttons: "Take photo" opens the phone camera, "Choose from gallery" opens the photo
 * library (a single input with `capture` would force the camera on Android and hide the gallery).
 * Photos are resized as soon as they are picked, previewed with a remove button, and handed to
 * the form through a hidden file input named `name`, so server actions read them with fd.getAll(name).
 */
export function PhotoPicker({ name, max = MAX_PHOTOS_PER_ENTRY, label = "Photos" }: { name: string; max?: number; label?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const hidden = useRef<HTMLInputElement>(null);

  // Keep the hidden input's files in step with the picked list.
  useEffect(() => {
    if (!hidden.current) return;
    try {
      const dt = new DataTransfer();
      items.forEach((i) => dt.items.add(i.file));
      hidden.current.files = dt.files;
    } catch {
      /* very old browsers: nothing to sync */
    }
  }, [items]);

  // Clear the photos when the surrounding form resets after a successful save.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const onReset = () => setItems((prev) => { prev.forEach((i) => URL.revokeObjectURL(i.url)); return []; });
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  async function add(input: HTMLInputElement) {
    const picked = Array.from(input.files ?? []);
    input.value = ""; // allow picking the same photo again after removing it
    if (!picked.length) return;
    setBusy(true);
    const resized = await Promise.all(picked.map((f) => (f.type.startsWith("image/") ? shrink(f) : Promise.resolve(f))));
    setBusy(false);
    const { accepted, errors } = pickPhotos(items.length, resized, max);
    setErrors(errors);
    if (accepted.length) setItems((prev) => [...prev, ...accepted.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }

  function remove(idx: number) {
    setItems((prev) => {
      URL.revokeObjectURL(prev[idx].url);
      return prev.filter((_, i) => i !== idx);
    });
    setErrors([]);
  }

  const full = items.length >= max;
  return (
    <div>
      <span className="label">{label}</span>
      <input ref={hidden} type="file" name={name} multiple accept="image/*" hidden tabIndex={-1} aria-hidden />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <label className={`btn-secondary cursor-pointer justify-center gap-2 py-3 sm:py-2 ${full || busy ? "pointer-events-none opacity-50" : ""}`}>
          <Icon name="camera" className="h-5 w-5" />
          Take photo
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={full || busy} onChange={(e) => add(e.currentTarget)} />
        </label>
        <label className={`btn-secondary cursor-pointer justify-center gap-2 py-3 sm:py-2 ${full || busy ? "pointer-events-none opacity-50" : ""}`}>
          <Icon name="image" className="h-5 w-5" />
          Choose from gallery
          <input type="file" accept="image/*" multiple className="sr-only" disabled={full || busy} onChange={(e) => add(e.currentTarget)} />
        </label>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {busy ? "Preparing photo…" : `Up to ${max} photos, each under ${MAX_UPLOAD_LABEL}. Large photos are made smaller automatically.`}
      </p>
      {errors.map((e) => <p key={e} className="mt-1 text-xs text-rose-600">{e}</p>)}
      {items.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {items.map((it, i) => (
            <div key={it.url} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" onClick={() => remove(i)} aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
