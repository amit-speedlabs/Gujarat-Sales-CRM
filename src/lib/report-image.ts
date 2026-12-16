"use client";

// Draws the daily report as a PNG (1080px wide, phone-friendly) with the browser canvas,
// so it can be shared to WhatsApp as a picture. No server or extra library involved.
import { activityHeading, clip, inr, reportTotals, type DailyReport } from "./daily-report";

const W = 1080;
const PAD = 56;
const NAVY = "#191f70";
const TEAL = "#37a0a5";
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const FONT = `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif`;
const f = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`;

type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (ctx.measureText(tryLine).width <= maxWidth || !line) line = tryLine;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  return lines;
}

/** One layout pass. With draw=false it only measures, so the canvas can be sized first. */
function paint(ctx: Ctx, r: DailyReport, logo: HTMLImageElement | null, draw: boolean): number {
  let y = 0;
  const text = (s: string, font: string, color: string, x = PAD, maxWidth = W - PAD - x, lh = 1.35) => {
    ctx.font = font;
    const size = Number(/(\d+)px/.exec(font)![1]);
    for (const line of wrap(ctx, s, maxWidth)) {
      if (draw) { ctx.fillStyle = color; ctx.fillText(line, x, y + size); }
      y += Math.round(size * lh);
    }
  };
  const rect = (x: number, top: number, w: number, h: number, color: string, radius = 0) => {
    if (!draw) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, top, w, h, radius);
    ctx.fill();
  };
  const heading = (s: string) => {
    y += 36;
    rect(PAD, y + 4, 8, 34, TEAL, 4);
    text(s, f(32, 700), INK, PAD + 22);
    y += 10;
  };
  const bullet = (s: string, color = INK) => {
    if (draw) { ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(PAD + 8, y + 17, 5, 0, Math.PI * 2); ctx.fill(); }
    text(s, f(26), color, PAD + 28);
    y += 6;
  };

  // Header band
  const headerH = 236;
  rect(0, 0, W, headerH, NAVY);
  if (logo) {
    rect(PAD, 44, 88, 88, "#ffffff", 20);
    if (draw) ctx.drawImage(logo, PAD + 10, 54, 68, 68);
  }
  const tx = logo ? PAD + 112 : PAD;
  y = 44;
  text("Daily Report", f(50, 700), "#ffffff", tx);
  text(r.dateLabel, f(28, 500), "#c7d2fe", tx);
  y = 160;
  text(`${r.repName}${r.repRole ? `  ·  ${r.repRole}` : ""}`, f(30, 600), "#ffffff", PAD);
  y = headerH + 32;

  // Stat tiles
  const t = reportTotals(r);
  const tiles: [string, number][] = [["Field visits", t.visits], ["Meetings", t.meetings], ["New added", r.newSchools.length], t.workshops ? ["Workshops", t.workshops] : ["Photos", t.photos]];
  const gap = 20;
  const tw = (W - PAD * 2 - gap * 3) / 4;
  tiles.forEach(([label, n], i) => {
    const x = PAD + i * (tw + gap);
    rect(x, y, tw, 150, "#eef0fb", 20);
    if (draw) {
      ctx.fillStyle = NAVY; ctx.font = f(60, 700); ctx.textAlign = "center";
      ctx.fillText(String(n), x + tw / 2, y + 78);
      ctx.fillStyle = MUTED; ctx.font = f(24, 500);
      ctx.fillText(label, x + tw / 2, y + 120);
      ctx.textAlign = "left";
    }
  });
  y += 150;
  if (r.tasksDone) { y += 18; text(`${r.tasksDone} task${r.tasksDone === 1 ? "" : "s"} completed`, f(24, 500), MUTED); }

  // Visits & meetings
  heading(`${t.workshops ? "Visits, meetings & workshops" : "Visits & meetings"} (${r.done.length})`);
  if (!r.done.length) text("No visits or meetings logged.", f(26), MUTED);
  r.done.forEach((a, i) => {
    const top = y;
    text(`${i + 1}. ${activityHeading(a)}`, f(28, 700), INK, PAD + 24);
    text([a.time, a.purpose].filter(Boolean).join("  ·  "), f(24), MUTED, PAD + 24);
    if (a.outcome) text(a.outcome, f(25, 600), "#0f766e", PAD + 24);
    if (a.notes) text(clip(a.notes, 240), f(24), INK, PAD + 24);
    if (a.nextSteps) text(`Next: ${clip(a.nextSteps, 160)}`, f(24), INK, PAD + 24);
    if (a.photos) text(`${a.photos} photo${a.photos === 1 ? "" : "s"}`, f(22, 500), MUTED, PAD + 24);
    rect(PAD, top + 4, 6, y - top - 8, a.kind === "Workshop" ? "#14b8a6" : a.kind === "Meeting" ? "#6366f1" : "#f59e0b", 3);
    y += 18;
    if (i < r.done.length - 1) { rect(PAD + 24, y - 10, W - PAD * 2 - 24, 2, LINE); y += 8; }
  });

  if (r.missed.length) {
    heading(`Planned but not done (${r.missed.length})`);
    for (const m of r.missed) bullet(`${m.school} · ${m.kind}${m.status === "Cancelled" ? " (cancelled)" : ""}`, MUTED);
  }
  if (r.newSchools.length) {
    heading(`New schools / institutes added (${r.newSchools.length})`);
    for (const s of r.newSchools) bullet(`${s.school}${s.city ? `, ${s.city}` : ""}`);
  }
  if (r.stageMoves.length) {
    heading(`Stage changes (${r.stageMoves.length})`);
    for (const m of r.stageMoves) bullet(`${m.school}: ${m.from ? `${m.from} → ` : ""}${m.to}`);
  }
  if (r.newDeals.length || r.closedDeals.length) {
    heading("Opportunities");
    for (const d of r.newDeals) bullet(`New: ${d.school} · ${inr(d.amount)} (${d.stage})`);
    for (const d of r.closedDeals) bullet(`${d.won ? "Won" : "Lost"}: ${d.school} · ${inr(d.amount)}`);
  }

  heading(`Plan for ${r.tomorrowLabel} (${r.tomorrow.length})`);
  if (!r.tomorrow.length) text("Nothing planned yet.", f(26), MUTED);
  for (const p of r.tomorrow) bullet(`${p.time ? `${p.time} · ` : ""}${p.school} · ${p.what}`);
  if (r.overdueTasks) { y += 6; text(`${r.overdueTasks} overdue task${r.overdueTasks === 1 ? "" : "s"}`, f(25, 600), "#be123c"); }

  // Footer
  y += 40;
  rect(0, y, W, 2, LINE);
  y += 22;
  text("STEMLearn.AI Sales CRM", f(22, 500), MUTED);
  return y + 30;
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/stemlearn-mark.png";
  });
}

export async function renderReportImage(r: DailyReport): Promise<Blob> {
  const logo = await loadLogo();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 10;
  const height = paint(canvas.getContext("2d")!, r, logo, false);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, canvas.height);
  paint(ctx, r, logo, true);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Could not create the image");
  return blob;
}

export function reportFileName(r: DailyReport) {
  return `daily-report-${r.repName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${r.date}.png`;
}
