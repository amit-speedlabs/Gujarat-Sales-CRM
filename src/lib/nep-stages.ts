// School levels as per NEP 2020 (5+3+3+4). Pre-Primary is kept separate from the Foundation
// years so sales can tell apart schools with and without a pre-school wing.
// Stored on Prospect.grades as a comma-separated list of the keys below.

export type NepStage = { key: string; name: string; range: string; grades: number[] };

/** Grade 0 stands for the pre-primary classes (Nursery, LKG, UKG). */
export const NEP_STAGES: NepStage[] = [
  { key: "Pre-Primary", name: "Pre-Primary", range: "Nursery–UKG", grades: [0] },
  { key: "Foundation", name: "Foundation Years", range: "Grades 1–2", grades: [1, 2] },
  { key: "Preparatory", name: "Preparatory Years", range: "Grades 3–5", grades: [3, 4, 5] },
  { key: "Middle", name: "Middle Years", range: "Grades 6–8", grades: [6, 7, 8] },
  { key: "Secondary", name: "Secondary Years", range: "Grades 9–10", grades: [9, 10] },
  { key: "Senior Secondary", name: "Senior Secondary Years", range: "Grades 11–12", grades: [11, 12] },
];

export const NEP_STAGE_KEYS = NEP_STAGES.map((s) => s.key);

const byKey = new Map(NEP_STAGES.map((s) => [s.key, s]));

/** "Middle Years (Grades 6–8)" */
export function stageLabel(key: string): string {
  const s = byKey.get(key);
  return s ? `${s.name} (${s.range})` : key;
}

/** Stored value → ordered stage keys (drops anything unknown). */
export function parseStages(value: string | null | undefined): string[] {
  const set = new Set((value ?? "").split(",").map((v) => v.trim()));
  return NEP_STAGE_KEYS.filter((k) => set.has(k));
}

/** Stored value → "Pre-Primary (Nursery–UKG), Middle Years (Grades 6–8)" */
export function formatStages(value: string | null | undefined, sep = ", "): string {
  return parseStages(value).map(stageLabel).join(sep);
}

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/years?|stage|grades?|std|class|standard/g, "").replace(/[^a-z0-9]/g, "");
const NAME_LOOKUP = new Map<string, string>();
for (const s of NEP_STAGES) {
  NAME_LOOKUP.set(norm(s.key), s.key);
  NAME_LOOKUP.set(norm(s.name), s.key);
}
for (const alias of ["preprimary", "nursery", "lkg", "ukg", "kg", "kindergarten", "preschool", "playgroup", "jrkg", "srkg"]) NAME_LOOKUP.set(alias, "Pre-Primary");
NAME_LOOKUP.set("foundational", "Foundation");
NAME_LOOKUP.set("primary", "Preparatory");
NAME_LOOKUP.set("highersecondary", "Senior Secondary");
NAME_LOOKUP.set("seniorsecondary", "Senior Secondary");

const stageForGrade = (g: number) => NEP_STAGES.find((s) => s.grades.includes(g))?.key;

/**
 * Turn free text into stage keys. Accepts stage names or labels ("Middle", "Middle Years (Grades 6–8)"),
 * pre-primary class names (Nursery, LKG, UKG), single grades ("Grade 7", "7") and ranges ("1-5", "6 to 10").
 * Returns the stages in NEP order plus the parts that could not be understood.
 */
export function toStages(input: string | string[] | null | undefined): { stages: string[]; unknown: string[] } {
  const parts = (Array.isArray(input) ? input : (input ?? "").split(/[;,|/]/)).map((p) => p.trim()).filter(Boolean);
  const found = new Set<string>();
  const unknown: string[] = [];
  for (const part of parts) {
    const named = NAME_LOOKUP.get(norm(part));
    if (named) { found.add(named); continue; }
    const range = part.match(/^(?:grades?|std\.?|class)?\s*(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})$/i);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y);
      if (a >= 1 && b <= 12) { for (let g = a; g <= b; g++) found.add(stageForGrade(g)!); continue; }
    }
    const single = part.match(/^(?:grades?|std\.?|class)?\s*(\d{1,2})$/i);
    if (single && Number(single[1]) >= 1 && Number(single[1]) <= 12) { found.add(stageForGrade(Number(single[1]))!); continue; }
    unknown.push(part);
  }
  return { stages: NEP_STAGE_KEYS.filter((k) => found.has(k)), unknown };
}

/** Prisma filter: schools whose stored list contains this stage. Matches whole items so "Secondary" ≠ "Senior Secondary". */
export function stageWhere(key: string) {
  return {
    OR: [{ grades: key }, { grades: { startsWith: `${key},` } }, { grades: { endsWith: `,${key}` } }, { grades: { contains: `,${key},` } }],
  };
}

/** Highest stage offered, used to group schools in analytics. */
export const COVERAGE_ORDER = [
  "Up to Senior Secondary", "Up to Secondary", "Up to Middle Years", "Up to Preparatory", "Up to Foundation", "Pre-Primary only",
];
export function gradeCoverage(value: string | null | undefined): string {
  const list = parseStages(value);
  if (!list.length) return "Not set";
  return COVERAGE_ORDER[NEP_STAGE_KEYS.length - 1 - NEP_STAGE_KEYS.indexOf(list[list.length - 1])];
}
