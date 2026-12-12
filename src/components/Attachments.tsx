"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { compressFormImages } from "@/lib/client-image";
import { uploadAttachments } from "@/server/activity-actions";

type File = { id: string; fileName: string; mimeType: string; size: number; caption: string | null; createdAt: Date | string; uploadedBy: { name: string } };

export function AttachmentGallery({ files }: { files: File[] }) {
  if (!files.length) return <p className="text-sm text-slate-500">No files yet.</p>;
  const images = files.filter((f) => f.mimeType.startsWith("image/"));
  const docs = files.filter((f) => !f.mimeType.startsWith("image/"));
  return (
    <div className="space-y-3">
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {images.map((f) => (
            <a key={f.id} href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="group relative block aspect-square overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/files/${f.id}`} alt={f.caption ?? f.fileName} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {docs.map((f) => (
            <li key={f.id} className="flex justify-between gap-2 py-1.5">
              <a href={`/api/files/${f.id}`} className="truncate text-brand-600 hover:underline">{f.fileName}</a>
              <span className="shrink-0 text-xs text-slate-500">{Math.ceil(f.size / 1024)} KB · {f.uploadedBy.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function UploadForm({ prospectId }: { prospectId: string }) {
  const [state, action, pending] = useActionState(uploadAttachments, undefined);
  const [, start] = useTransition();
  const [preparing, setPreparing] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} onSubmit={async (e) => {
      e.preventDefault();
      setPreparing(true);
      const fd = await compressFormImages(new FormData(e.currentTarget));
      setPreparing(false);
      start(() => action(fd));
    }} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input type="hidden" name="prospectId" value={prospectId} />
      <input type="file" name="files" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" />
      <input name="caption" placeholder="Caption (optional)" className="input sm:max-w-[12rem]" />
      <button className="btn-secondary" disabled={pending || preparing}>{pending || preparing ? "Uploading…" : "Upload"}</button>
      {state?.error && <span className="text-xs text-rose-600">{state.error}</span>}
    </form>
  );
}
