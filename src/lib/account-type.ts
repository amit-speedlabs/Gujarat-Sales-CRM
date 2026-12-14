// Account types: the CRM sells to schools and to coaching institutes. Both live in the Prospect
// table; Prospect.accountType says which one a record is. Shared columns are reused with
// type-specific labels (e.g. principalName = "Principal" for a school, "Owner / Director" for a
// coaching institute). Coaching-only data: exams (courses offered) and deliveryMode.
// Pure helpers so they can be unit-tested and used on both server and client.

export const SCHOOL = "School";
export const COACHING = "Coaching";
export const ACCOUNT_TYPES = [SCHOOL, COACHING] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<string, string> = { School: "School", Coaching: "Coaching institute" };
/** Plural labels for filters and headings. */
export const ACCOUNT_TYPE_PLURALS: Record<string, string> = { School: "Schools", Coaching: "Coaching institutes" };

export const isCoaching = (t: string | null | undefined) => t === COACHING;

/** Valid account type, or School for anything unknown (old records, blank imports). */
export function accountTypeOf(t: string | null | undefined): AccountType {
  return t === COACHING ? COACHING : SCHOOL;
}

/** Map free text from imports ("Coaching Centre", "classes", "tuition", "school") to a type. Null when unclear. */
export function normaliseAccountType(raw: string | null | undefined): AccountType | null {
  const k = (raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!k) return null;
  if (k.includes("school")) return SCHOOL;
  if (["coaching", "classes", "class", "tuition", "tutorial", "institute", "academy", "centre", "center"].some((w) => k.includes(w))) return COACHING;
  return null;
}

/** Valid ?type= filter value, or undefined for "all". */
export function typeParam(v: string | null | undefined): AccountType | undefined {
  return v === SCHOOL || v === COACHING ? v : undefined;
}

// ---- Coaching vocabulary ----
export type Exam = { key: string; label: string };
export const EXAMS: Exam[] = [
  { key: "JEE", label: "JEE (Main / Advanced)" },
  { key: "NEET", label: "NEET" },
  { key: "GUJCET", label: "GUJCET" },
  { key: "Foundation", label: "Foundation (Class 6–10)" },
  { key: "Boards", label: "Board exams (Class 10 / 12)" },
  { key: "Olympiad", label: "Olympiads / NTSE" },
  { key: "CUET", label: "CUET" },
  { key: "Commerce", label: "CA / Commerce" },
  { key: "Govt Exams", label: "Govt jobs (UPSC / GPSC / Banking)" },
  { key: "Other", label: "Other courses" },
];
export const EXAM_KEYS = EXAMS.map((e) => e.key);
const examByKey = new Map(EXAMS.map((e) => [e.key, e]));
export const examLabel = (key: string) => examByKey.get(key)?.label ?? key;

/** Stored comma list → ordered exam keys (drops unknown). */
export function parseExams(value: string | null | undefined): string[] {
  const set = new Set((value ?? "").split(",").map((v) => v.trim()));
  return EXAM_KEYS.filter((k) => set.has(k));
}

export function formatExams(value: string | null | undefined, sep = ", "): string {
  return parseExams(value).join(sep);
}

const examNorm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
const EXAM_LOOKUP = new Map<string, string>();
for (const e of EXAMS) { EXAM_LOOKUP.set(examNorm(e.key), e.key); EXAM_LOOKUP.set(examNorm(e.label), e.key); }
for (const [alias, key] of Object.entries({
  jeemain: "JEE", jeeadvanced: "JEE", iitjee: "JEE", iit: "JEE", engineering: "JEE",
  medical: "NEET", aiims: "NEET", neetug: "NEET",
  gujcet: "GUJCET",
  foundation: "Foundation", prefoundation: "Foundation", jeefoundation: "Foundation", neetfoundation: "Foundation",
  boards: "Boards", board: "Boards", boardexams: "Boards", board1012: "Boards", hsc: "Boards", ssc: "Boards", tuition: "Boards",
  olympiad: "Olympiad", olympiads: "Olympiad", ntse: "Olympiad", kvpy: "Olympiad",
  cuet: "CUET",
  ca: "Commerce", cafoundation: "Commerce", commerce: "Commerce", cs: "Commerce",
  upsc: "Govt Exams", gpsc: "Govt Exams", banking: "Govt Exams", ssc_cgl: "Govt Exams", govt: "Govt Exams", governmentexams: "Govt Exams", competitive: "Govt Exams",
  other: "Other", others: "Other",
})) EXAM_LOOKUP.set(alias.replace(/_/g, ""), key);

/** Free text ("JEE Main; NEET, Foundation") → exam keys in list order, plus anything not understood. */
export function toExams(input: string | string[] | null | undefined): { exams: string[]; unknown: string[] } {
  const parts = (Array.isArray(input) ? input : (input ?? "").split(/[;,|/+]/)).map((p) => p.trim()).filter(Boolean);
  const found = new Set<string>();
  const unknown: string[] = [];
  for (const p of parts) {
    const k = EXAM_LOOKUP.get(examNorm(p));
    if (k) found.add(k);
    else unknown.push(p);
  }
  return { exams: EXAM_KEYS.filter((k) => found.has(k)), unknown };
}

/** Prisma filter: institutes whose stored exam list contains this key (whole items only). */
export function examWhere(key: string) {
  return {
    OR: [{ exams: key }, { exams: { startsWith: `${key},` } }, { exams: { endsWith: `,${key}` } }, { exams: { contains: `,${key},` } }],
  };
}

export const COACHING_TYPES = ["Standalone centre", "Multi-branch chain", "Franchise centre", "Online-first", "School-integrated coaching"];
export const DELIVERY_MODES = ["Offline (classroom)", "Online", "Hybrid"];
export const COACHING_FACILITIES = [
  "Smart classrooms", "Computer lab", "Library / study hall", "Test centre (CBT)", "Own learning app",
  "Doubt-solving desk", "Hostel / PG tie-up", "Wi-Fi campus",
];
export const COACHING_CONTACT_ROLES = [
  "Owner / Founder", "Director", "Centre Head", "Academic Head", "Physics Faculty", "Chemistry Faculty",
  "Maths Faculty", "Biology Faculty", "Counsellor", "Admin / Office", "Accounts", "Marketing",
];

/** Coaching batch/enrolment bands (smaller than schools). */
export const COACHING_SIZE_BANDS = [
  { label: "Up to 100", max: 100 },
  { label: "101 – 300", max: 300 },
  { label: "301 – 1,000", max: 1000 },
  { label: "1,001 – 3,000", max: 3000 },
  { label: "3,000+", max: Infinity },
];

/**
 * Words used on screen for each type. Shared columns keep their names in the database; only
 * the labels change. "noun" is the lower-case word for the account itself.
 */
export type TypeWords = {
  noun: string; Noun: string; nouns: string;
  typeField: string; types: string[]; students: string; branches: string; teachers: string; fee: string;
  head: string; headShort: string; coordinator: string; coordinatorShort: string; management: string;
  partners: string; partnersHint: string; facilities: string[]; contactRoles: string[]; profile: string;
};

const SCHOOL_TYPE_LIST = ["Private", "Government", "Semi-Government", "Trust-managed", "Chain School"];
const SCHOOL_FACILITY_LIST = [
  "Smart classrooms", "Computer lab", "Science labs", "Robotics / ATL lab", "Library", "Sports ground",
  "Auditorium", "School transport", "Hostel", "Wi-Fi campus",
];
const SCHOOL_CONTACT_ROLE_LIST = [
  "Trustee / Owner", "Director", "Vice Principal", "Academic Coordinator", "Section Head",
  "Subject Teacher", "Science Faculty", "Maths Faculty", "Computer / IT Faculty",
  "Admin / Office", "Accounts", "Purchase",
];

export const WORDS: Record<AccountType, TypeWords> = {
  School: {
    noun: "school", Noun: "School", nouns: "schools",
    typeField: "School type", types: SCHOOL_TYPE_LIST, students: "Number of students", branches: "Number of branches",
    teachers: "Number of teachers", fee: "Annual fee per student (₹)",
    head: "Principal", headShort: "Principal", coordinator: "School coordinator", coordinatorShort: "Coordinator",
    management: "School management / trust name",
    partners: "Current ed-tech / coaching partners", partnersHint: "e.g. Byju's for JEE, local robotics vendor",
    facilities: SCHOOL_FACILITY_LIST, contactRoles: SCHOOL_CONTACT_ROLE_LIST, profile: "School profile",
  },
  Coaching: {
    noun: "institute", Noun: "Institute", nouns: "institutes",
    typeField: "Institute type", types: COACHING_TYPES, students: "Students enrolled", branches: "Number of centres / branches",
    teachers: "Number of faculty", fee: "Course fee per student per year (₹)",
    head: "Owner / Director", headShort: "Director", coordinator: "Centre head / Academic head", coordinatorShort: "Centre head",
    management: "Brand / company name",
    partners: "Current content / test-series / ed-tech partners", partnersHint: "e.g. Allen DLP material, Testbook test series",
    facilities: COACHING_FACILITIES, contactRoles: COACHING_CONTACT_ROLES, profile: "Institute profile",
  },
};

export const wordsFor = (t: string | null | undefined) => WORDS[accountTypeOf(t)];
