// Duplicate detection for prospects (PRD 4B). Pure scoring so it can be tested.

const STOP_WORDS = new Set([
  "the", "school", "schools", "of", "and", "sr", "senior", "secondary", "higher",
  "hr", "sec", "english", "medium", "eng", "med", "vidyalay", "vidyalaya",
  "international", "intl", "academy", "high", "primary",
]);

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .join(" ")
    .trim();
}

export function phoneKey(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 6 ? digits.slice(-10) : null;
}

function bigrams(s: string): string[] {
  const t = s.replace(/\s+/g, " ");
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}

/** Sørensen–Dice similarity on character bigrams, 0..1. */
export function nameSimilarity(a: string, b: string): number {
  const x = normaliseName(a);
  const y = normaliseName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  // "Udgam" vs "Udgam for children": every distinctive word of one name appears in the other.
  const tx = x.split(" ");
  const ty = y.split(" ");
  const [short, long] = tx.length <= ty.length ? [tx, new Set(ty)] : [ty, new Set(tx)];
  const containment = short.every((w) => long.has(w)) && short.join("").length >= 4 ? 0.8 : 0;
  const bx = bigrams(x);
  const by = bigrams(y);
  if (!bx.length || !by.length) return containment;
  const counts = new Map<string, number>();
  for (const g of bx) counts.set(g, (counts.get(g) ?? 0) + 1);
  let overlap = 0;
  for (const g of by) {
    const c = counts.get(g) ?? 0;
    if (c > 0) {
      overlap++;
      counts.set(g, c - 1);
    }
  }
  return Math.max(containment, (2 * overlap) / (bx.length + by.length));
}

export type DuplicateInput = {
  schoolName: string;
  city?: string | null;
  pinCode?: string | null;
  phone?: string | null;
  email?: string | null;
  affiliationNo?: string | null;
};

export type DuplicateCandidate = DuplicateInput & { id: string };

export type DuplicateMatch = {
  id: string;
  score: number; // 0..100
  level: "strong" | "possible";
  reasons: string[];
};

const eq = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export function scoreDuplicate(input: DuplicateInput, c: DuplicateCandidate): DuplicateMatch | null {
  const reasons: string[] = [];
  let score = 0;

  const sim = nameSimilarity(input.schoolName, c.schoolName);
  const sameCity = eq(input.city, c.city);
  const samePin = eq(input.pinCode, c.pinCode);

  if (phoneKey(input.phone) && phoneKey(input.phone) === phoneKey(c.phone)) {
    score += 60;
    reasons.push("Same phone number");
  }
  if (eq(input.email, c.email)) {
    score += 60;
    reasons.push("Same email");
  }
  if (eq(input.affiliationNo, c.affiliationNo)) {
    score += 70;
    reasons.push("Same affiliation number");
  }
  if (sim >= 0.6) {
    score += Math.round(sim * 50);
    reasons.push(sim >= 0.95 ? "Same school name" : `Similar name (${Math.round(sim * 100)}%)`);
    if (sameCity) {
      score += 20;
      reasons.push("Same city");
    }
    if (samePin) {
      score += 20;
      reasons.push("Same PIN code");
    }
  }

  score = Math.min(100, score);
  if (score < 45) return null;
  // A similar name alone (different city, no shared identifiers) is only "possible".
  return { id: c.id, score, level: score >= 70 ? "strong" : "possible", reasons };
}

export function findDuplicates(input: DuplicateInput, candidates: DuplicateCandidate[]): DuplicateMatch[] {
  return candidates
    .map((c) => scoreDuplicate(input, c))
    .filter((m): m is DuplicateMatch => m !== null)
    .sort((a, b) => b.score - a.score);
}
