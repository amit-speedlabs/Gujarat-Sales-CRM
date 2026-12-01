// Opportunity stages and value rules. Pure so they can be unit-tested.

export const OPP_STAGES: { name: string; probability: number; open: boolean; won?: boolean }[] = [
  { name: "Qualification", probability: 10, open: true },
  { name: "Needs Analysis", probability: 25, open: true },
  { name: "Proposal", probability: 50, open: true },
  { name: "Negotiation", probability: 70, open: true },
  { name: "Verbal Commitment", probability: 90, open: true },
  { name: "Won", probability: 100, open: false, won: true },
  { name: "Lost", probability: 0, open: false },
];
export const OPP_STAGE_NAMES = OPP_STAGES.map((s) => s.name);
export const OPEN_OPP_STAGES = OPP_STAGES.filter((s) => s.open).map((s) => s.name);

export const LOST_REASONS = [
  "Price / budget", "Chose competitor", "No decision / postponed", "Product fit", "Management change", "Other",
];

export const DEFAULT_APPROVAL_THRESHOLD = 500000; // ₹5 lakh

export function stageProbability(stage: string): number {
  return OPP_STAGES.find((s) => s.name === stage)?.probability ?? 0;
}

export type LineInput = { programmeId: string; students?: number | null; pricePerUnit?: number | null; amount?: number | null };

/** Line amount is students × price when both are given, otherwise the amount typed in. */
export function lineAmount(l: LineInput): number {
  if (l.students && l.pricePerUnit) return Math.round(l.students * l.pricePerUnit);
  return Math.max(0, Math.round(l.amount ?? 0));
}

export function totalAmount(lines: LineInput[]): number {
  return lines.reduce((a, l) => a + lineAmount(l), 0);
}

/**
 * Opportunities at or above the threshold need a manager's approval before they can be
 * moved to Verbal Commitment or Won. A change in value after approval re-opens approval.
 */
export function approvalNeeded(amount: number, threshold: number): boolean {
  return threshold > 0 && amount >= threshold;
}

export function stageNeedsApproval(stage: string): boolean {
  return stage === "Verbal Commitment" || stage === "Won";
}

/** Current Indian academic year label, e.g. "2026-27" (April start). */
export function academicYear(d = new Date()): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

export const APPROVAL_STYLE: Record<string, string> = {
  "Not Required": "bg-slate-100 text-slate-600 ring-slate-200",
  Pending: "bg-amber-50 text-amber-800 ring-amber-200",
  Approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 ring-rose-200",
};
