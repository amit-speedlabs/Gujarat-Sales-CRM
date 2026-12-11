// Pure analytics helpers used by Reports & Analytics. No database access, so they can be tested.

const IST = 330 * 60000;
const DAY = 864e5;

/** "2026-12" month key in IST. */
export const monthKey = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 7);

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
}

export const shortMonth = (key: string) => monthLabel(key).split(" ")[0];

/** The last `n` month keys ending with the month of `now` (oldest first). */
export function lastMonths(n: number, now = new Date()): string[] {
  const [y, m] = monthKey(now).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/** The next `n` month keys starting with the month of `now`. */
export function nextMonths(n: number, now = new Date()): string[] {
  const [y, m] = monthKey(now).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7));
}

/** Count (or sum) items per month for the given month keys. */
export function bucketByMonth<T>(items: T[], date: (t: T) => Date | null | undefined, months: string[], value: (t: T) => number = () => 1) {
  const m = new Map(months.map((k) => [k, 0]));
  for (const it of items) {
    const d = date(it);
    if (!d) continue;
    const k = monthKey(d);
    if (m.has(k)) m.set(k, m.get(k)! + value(it));
  }
  return months.map((k) => ({ key: k, label: monthLabel(k), short: shortMonth(k), value: m.get(k)! }));
}

export function pct(n: number, d: number): number | null {
  return d > 0 ? Math.round((n / d) * 100) : null;
}

export function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

/** The period of the same length immediately before [start, end]. */
export function previousPeriod(start: Date, end: Date) {
  const len = end.getTime() - start.getTime();
  return { start: new Date(start.getTime() - len - 1), end: new Date(start.getTime() - 1) };
}

export type HistoryRow = { prospectId: string; fromStageId: string | null; toStageId: string; createdAt: Date };

/**
 * Average days spent in each stage, from status history. A stay starts when a prospect
 * enters a stage and ends at its next stage change; stays still open count up to `now`
 * only when `includeOpen` is set.
 */
export function stageDurations(history: HistoryRow[], now = new Date(), includeOpen = false) {
  const byProspect = new Map<string, HistoryRow[]>();
  for (const h of history) {
    if (h.fromStageId && h.fromStageId === h.toStageId) continue; // notes, not moves
    const list = byProspect.get(h.prospectId) ?? [];
    list.push(h);
    byProspect.set(h.prospectId, list);
  }
  const acc = new Map<string, { days: number; n: number }>();
  for (const rows of byProspect.values()) {
    rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    rows.forEach((r, i) => {
      const next = rows[i + 1];
      if (!next && !includeOpen) return;
      const endAt = next ? next.createdAt : now;
      const a = acc.get(r.toStageId) ?? { days: 0, n: 0 };
      a.days += Math.max(0, (endAt.getTime() - r.createdAt.getTime()) / DAY);
      a.n++;
      acc.set(r.toStageId, a);
    });
  }
  return new Map([...acc.entries()].map(([k, v]) => [k, { avgDays: v.days / v.n, n: v.n }]));
}

/**
 * Funnel built from the furthest stage each prospect ever reached (from history), so a
 * school that went Proposal → Lost still counts as having reached Proposal.
 */
export function funnelReach(
  history: { prospectId: string; toStageId: string }[],
  current: { id: string; stageId: string }[],
  funnelStages: { id: string; order: number }[],
) {
  const orderOf = new Map(funnelStages.map((s) => [s.id, s.order]));
  const furthest = new Map<string, number>();
  const bump = (pid: string, sid: string) => {
    const o = orderOf.get(sid);
    if (o != null) furthest.set(pid, Math.max(furthest.get(pid) ?? -Infinity, o));
  };
  const inScope = new Set(current.map((p) => p.id));
  for (const p of current) bump(p.id, p.stageId);
  for (const h of history) if (inScope.has(h.prospectId)) bump(h.prospectId, h.toStageId);
  const total = current.length;
  const reached = funnelStages.map((s, i) =>
    i === 0 ? total : current.filter((p) => (furthest.get(p.id) ?? -Infinity) >= s.order).length);
  return funnelStages.map((s, i) => ({
    stageId: s.id,
    reached: reached[i],
    ofTotal: pct(reached[i], total),
    fromPrev: i === 0 ? null : pct(reached[i], reached[i - 1]),
  }));
}

export type FollowUpRow = { status: string; dueAt: Date; completedAt: Date | null };

/** How well follow-ups due in a period were handled. */
export function followUpDiscipline(rows: FollowUpRow[], now = new Date()) {
  let onTime = 0, late = 0, overdue = 0, upcoming = 0, cancelled = 0;
  for (const r of rows) {
    if (r.status === "Cancelled") cancelled++;
    else if (r.status === "Done") {
      // Same-day completion counts as on time.
      if (r.completedAt && r.completedAt.getTime() <= r.dueAt.getTime() + DAY) onTime++;
      else late++;
    } else if (r.dueAt < now) overdue++;
    else upcoming++;
  }
  const due = onTime + late + overdue;
  return { total: rows.length, onTime, late, overdue, upcoming, cancelled, onTimeRate: pct(onTime, due) };
}

export type OppRow = { stage: string; amount: number; probability: number; expectedCloseDate: Date | null; createdAt: Date; closedAt: Date | null };

/** Open pipeline by expected close month: total and probability-weighted. Overdue closes go into the first month. */
export function forecastByMonth(opps: OppRow[], months: string[], openStages: string[]) {
  const rows = months.map((k) => ({ key: k, label: monthLabel(k), short: shortMonth(k), count: 0, total: 0, weighted: 0 }));
  let undated = { count: 0, total: 0, weighted: 0 };
  for (const o of opps) {
    if (!openStages.includes(o.stage)) continue;
    const w = (o.amount * o.probability) / 100;
    if (!o.expectedCloseDate) { undated = { count: undated.count + 1, total: undated.total + o.amount, weighted: undated.weighted + w }; continue; }
    let k = monthKey(o.expectedCloseDate);
    if (k < months[0]) k = months[0];
    const r = rows.find((x) => x.key === k);
    if (!r) continue;
    r.count++; r.total += o.amount; r.weighted += w;
  }
  return { rows, undated };
}

/** Win rate and average cycle (creation → won) for deals closed in a period. */
export function dealStats(closed: OppRow[]) {
  const won = closed.filter((o) => o.stage === "Won");
  const lost = closed.filter((o) => o.stage === "Lost");
  const cycle = won.filter((o) => o.closedAt).map((o) => (o.closedAt!.getTime() - o.createdAt.getTime()) / DAY);
  const wonValue = won.reduce((a, o) => a + o.amount, 0);
  return {
    won: won.length, lost: lost.length, wonValue,
    winRate: pct(won.length, won.length + lost.length),
    avgDeal: won.length ? wonValue / won.length : null,
    avgCycleDays: cycle.length ? cycle.reduce((a, b) => a + b, 0) / cycle.length : null,
  };
}

export type SegmentRow = { label: string; schools: number; won: number; students: number; potential: number; wonStudents: number };

/** Group schools into segments with counts, wins, student reach and potential. */
export function segment<T>(items: T[], key: (t: T) => string, isWon: (t: T) => boolean, students: (t: T) => number, potential: (t: T) => number, order?: string[]): SegmentRow[] {
  const m = new Map<string, SegmentRow>();
  for (const it of items) {
    const label = key(it);
    const r = m.get(label) ?? { label, schools: 0, won: 0, students: 0, potential: 0, wonStudents: 0 };
    r.schools++; r.students += students(it); r.potential += potential(it);
    if (isWon(it)) { r.won++; r.wonStudents += students(it); }
    m.set(label, r);
  }
  const rows = [...m.values()];
  if (order) {
    const idx = (l: string) => { const i = order.indexOf(l); return i < 0 ? order.length + (l === "Not set" ? 1 : 0) : i; };
    return rows.sort((a, b) => idx(a.label) - idx(b.label));
  }
  return rows.sort((a, b) => (a.label === "Not set" ? 1 : b.label === "Not set" ? -1 : b.schools - a.schools));
}
