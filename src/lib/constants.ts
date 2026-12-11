import { BOARDS } from "./school-profile";

/** School boards ("category" in the PRD). */
export const SCHOOL_CATEGORIES = BOARDS;
export const SCHOOL_TYPES = ["Private", "Government", "Semi-Government", "Trust-managed", "Chain School"];
export const PRIORITIES = ["Hot", "Warm", "Cold"] as const;
export const GRADES = [
  "Pre-Primary",
  "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6",
  "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12",
];

export const DEFAULT_STAGES: { name: string; color: string; isWon?: boolean; isClosed?: boolean }[] = [
  { name: "New Prospect", color: "slate" },
  { name: "Contact Attempted", color: "slate" },
  { name: "Connected", color: "sky" },
  { name: "Meeting Scheduled", color: "sky" },
  { name: "Meeting Completed", color: "indigo" },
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

// ---- Daily visits ----
export const VISIT_TYPES = [
  "First Visit / Introduction", "Follow-up Visit", "Product Demo", "Proposal Discussion",
  "Negotiation", "Relationship Visit", "Training / Onboarding", "Payment / Documentation", "Other",
];
export const VISIT_OUTCOMES = [
  "Positive - interested", "Meeting scheduled", "Proposal requested", "Decision maker unavailable",
  "Call back later", "Not interested", "School closed", "Other",
];

// ---- Meetings ----
export const MEETING_TYPES = [
  "Introductory", "Product Demo", "Proposal Discussion", "Negotiation", "Management Meeting",
  "Review / Escalation", "Teacher Training", "Onboarding", "Other",
];
export const MEETING_MODES = ["In-person", "Online", "Phone"];
export const MEETING_OUTCOMES = [
  "Positive - next step agreed", "Proposal requested", "Needs more information", "Decision pending",
  "Deal agreed", "Not interested", "Rescheduled", "Other",
];

export const TASK_PRIORITIES = ["High", "Normal", "Low"];

// Mapping from activities to the prospect sales stage they imply (forward-only).
export const STAGE_FOR = {
  visit: "Contact Attempted",
  connected: "Connected",
  meetingScheduled: "Meeting Scheduled",
  meetingCompleted: "Meeting Completed",
  opportunity: "Interested",
  won: "Won / Converted",
};
