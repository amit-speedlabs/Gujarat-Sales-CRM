"use client";

import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { reportText, whatsappLink, type DailyReport } from "@/lib/daily-report";
import { renderReportImage, reportFileName } from "@/lib/report-image";

/** "Send on WhatsApp" as text, or as a picture of the report (share sheet on phones, download on computers). */
export function ShareReport({ report }: { report: DailyReport }) {
  const text = reportText(report);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function shareImage() {
    setBusy(true);
    setNote(null);
    try {
      const blob = await renderReportImage(report);
      const file = new File([blob], reportFileName(report), { type: "image/png" });
      setPreview(URL.createObjectURL(blob));
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `Daily report · ${report.repName}` });
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return; // closed the share sheet
        }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setNote("Image saved to your downloads. In WhatsApp, open the chat and attach it as a photo.");
    } catch {
      setNote("Sorry, the image could not be created on this device. Send it as text instead.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Report text copied. Paste it into any chat.");
    } catch {
      setNote("Copy is blocked in this browser. Use Send as text instead.");
    }
  }

  return (
    <div className="card p-4">
      <div className="text-sm font-semibold text-slate-900">Share on WhatsApp</div>
      <p className="mt-1 text-xs text-slate-500">Choose the chat or group in WhatsApp after you tap.</p>
      <div className="mt-3 grid grid-cols-1 gap-2">
        <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer"
          className="btn-primary justify-center !bg-[#1fa855] hover:!bg-[#178a45]">
          <Icon name="chat" /> Send as text
        </a>
        <button type="button" onClick={shareImage} disabled={busy} className="btn-secondary justify-center">
          <Icon name="image" /> {busy ? "Creating image…" : "Send as image"}
        </button>
        <button type="button" onClick={copy} className="btn-secondary justify-center">
          <Icon name="check" /> Copy text
        </button>
      </div>
      {note && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{note}</p>}
      {preview && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-brand-600">Show the image</summary>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Daily report image" className="mt-2 w-full max-w-sm rounded-lg border border-slate-200" />
        </details>
      )}
    </div>
  );
}
