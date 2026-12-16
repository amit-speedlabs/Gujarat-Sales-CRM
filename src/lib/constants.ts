import { BOARDS } from "./school-profile";
import { WORDS } from "./account-type";

/** School boards ("category" in the PRD). */
export const SCHOOL_CATEGORIES = BOARDS;
export const SCHOOL_TYPES = WORDS.School.types;
export const PRIORITIES = ["Hot", "Warm", "Cold"] as const;
/** School levels offered (NEP 2020 stages). See src/lib/nep-stages.ts. */
export { NEP_STAGE_KEYS as GRADES } from "./nep-stages";

export const DEFAULT_STAGES: { name: string; color: string; isWon?: boolean; isClosed?: boolean }[] = [
  { name: "New Prospect", color: "slate" },
  { name: "Contact Attempted", color: "slate" },
  { name: "Connected", color: "sky" },
  { name: "Meeting Scheduled", color: "sky" },
  { name: "Meeting Completed", color: "indigo" },
  { name: "Workshop Done", color: "indigo" },
  { name: "Interested", color: "indigo" },
  { name: "Proposal Shared", color: "violet" },
  { name: "Negotiation", color: "amber" },
  { name: "Decision Pending", color: "amber" },
  { name: "Won / Converted", color: "emerald", isWon: true, isClosed: true },
  { name: "Lost", color: "rose", isClosed: true },
  { name: "On Hold", color: "zinc" },
  { name: "Not Interested", color: "rose", isClosed: true },
];


export const DEFAULT_LEAD_SOURCES = [
  "Direct Visit", "Website", "Referral", "Cold Calling", "Exhibition / Event",
  "Education Consultant", "Existing Partner", "Channel Partner", "AEM",
  "Guj Sales Team", "CoE", "Other",
];

// Placeholder list: the PRD names "Prospect Channel" without values. Editable in Settings.
export const DEFAULT_CHANNELS = ["Direct Sales", "Channel Partner", "Inside Sales", "Partnership", "Online / Inbound"];

export const DEFAULT_PROGRAMMES: { name: string; code?: string }[] = [
  { name: "School Integrated Programme", code: "SIP" },
  { name: "JEE Foundation" },
  { name: "NEET Foundation" },
  { name: "AI & Robotics" },
  { name: "Coding" },
  { name: "Data Science" },
  { name: "AI Olympiad" },
  { name: "STEM Education" },
  { name: "Digital Learning / LMS" },
  { name: "Teacher Training" },
  { name: "Other" },
];

export const FOLLOWUP_TYPES = ["Call", "Visit", "Meeting", "Email", "WhatsApp", "Other"];

export const STAGE_COLORS: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  zinc: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

export const PRIORITY_COLORS: Record<string, string> = {
  Hot: "bg-rose-50 text-rose-700 ring-rose-200",
  Warm: "bg-amber-50 text-amber-800 ring-amber-200",
  Cold: "bg-sky-50 text-sky-700 ring-sky-200",
};

// ---- Visits & Meetings (one activity, see the Meeting model) ----
export const KIND_VISIT = "Field visit";
export const KIND_MEETING = "Meeting";
export const KIND_WORKSHOP = "Workshop";
/** Kinds created from the Visits & Meetings form. Workshops have their own form (/workshops). */
export const ACTIVITY_KINDS = [KIND_VISIT, KIND_MEETING];
export const ACTIVITY_PURPOSES = [
  "Introduction", "Follow-up", "Product Demo", "Proposal Discussion", "Negotiation", "Management Meeting",
  "Relationship Building", "Review / Escalation", "Training / Onboarding", "Payment / Documentation", "Other",
];
export const MEETING_MODES = ["In-person", "Online", "Phone"];
export const ACTIVITY_OUTCOMES = [
  "Positive - interested", "Positive - next step agreed", "Meeting scheduled", "Proposal requested",
  "Needs more information", "Decision pending", "Deal agreed", "Decision maker unavailable",
  "Call back later", "Not interested", "School closed", "Institute closed", "Rescheduled", "Other",
];

export const TASK_PRIORITIES = ["High", "Normal", "Low"];

// Mapping from activities to the prospect sales stage they imply (forward-only).
export const STAGE_FOR = {
  visit: "Contact Attempted",
  connected: "Connected",
  meetingScheduled: "Meeting Scheduled",
  meetingCompleted: "Meeting Completed",
  workshopDone: "Workshop Done",
  opportunity: "Interested",
  won: "Won / Converted",
};

// ---- Robotics & AI workshops (Meeting rows with kind "Workshop", see src/lib/workshop.ts) ----
export const WORKSHOP_TOPICS = ["Robotics & AI", "Robotics", "Artificial Intelligence", "Coding", "Drones", "IoT / Electronics", "STEM / Science", "Other"];
export const WORKSHOP_FORMATS = ["Free demo", "Paid"];
export const WORKSHOP_FEEDBACK = ["Excellent", "Good", "Average", "Poor"];
export const WORKSHOP_OUTCOMES = [
  "Wants the full programme", "Proposal requested", "Another workshop requested", "Positive - decision pending",
  "Needs more information", "Management meeting agreed", "Not interested", "Other",
];
