// Role-based access control. Roles are stored as strings on User.role.

export const ROLES = {
  SUPER_ADMIN: "Super Admin",
  CRM_ADMIN: "CRM Administrator",
  MANAGEMENT: "Management / Founder",
  SALES_OPS: "Sales Operations",
  STATE_HEAD: "State Head",
  RSM: "Regional Sales Manager",
  BDM: "Business Development Manager",
  ASM: "Area Sales Manager",
  SALES_EXEC: "Sales Executive",
} as const;

export type Role = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as Role[];

export function isRole(value: string): value is Role {
  return value in ROLES;
}

export const PERMISSIONS = [
  "users.manage", // create, edit, deactivate users; assign roles and managers
  "team.view", // see team members and their activity
  "prospects.viewAll", // organisation-wide visibility
  "prospects.viewRegion", // visibility over prospects in the user's states
  "prospects.create",
  "prospects.edit", // edit prospects within the user's scope
  "prospects.assign", // assign / reassign within scope
  "prospects.merge",
  "pipeline.view",
  "reports.view",
  "data.export",
  "data.import",
  "meetings.review", // review meeting outcomes of team members
  "opportunities.approve", // approve high-value opportunities
  "settings.manage", // stages, lead sources, channels, programmes
  "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: Permission[] = [...PERMISSIONS];
const FIELD: Permission[] = ["prospects.create", "prospects.edit", "pipeline.view"];
const MANAGER: Permission[] = [...FIELD, "team.view", "prospects.assign", "reports.view", "meetings.review"];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: ALL,
  CRM_ADMIN: ALL,
  // Read-only by default (PRD 2B)
  MANAGEMENT: ["prospects.viewAll", "team.view", "pipeline.view", "reports.view", "data.export"],
  SALES_OPS: [
    "prospects.viewAll",
    ...MANAGER,
    "prospects.merge",
    "data.export",
    "data.import",
  ],
  STATE_HEAD: [...MANAGER, "prospects.viewRegion", "opportunities.approve", "data.export"],
  RSM: [...MANAGER, "prospects.viewRegion", "opportunities.approve", "data.export"],
  ASM: MANAGER,
  BDM: [...FIELD, "reports.view"],
  SALES_EXEC: FIELD,
};

export function can(role: string, permission: Permission): boolean {
  if (!isRole(role)) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export type NavKey =
  | "dashboard"
  | "prospects"
  | "schools"
  | "visits"
  | "workshops"
  | "daily-report"
  | "followups"
  | "pipeline"
  | "opportunities"
  | "team"
  | "reports"
  | "import-export"
  | "settings";

export type NavItem = { key: NavKey; label: string; href: string; icon: string };

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/", icon: "home" },
  { key: "prospects", label: "My Prospects", href: "/prospects", icon: "target" },
  { key: "schools", label: "All Institutes", href: "/schools", icon: "school" },
  { key: "visits", label: "Visits & Meetings", href: "/visits", icon: "map" },
  { key: "workshops", label: "Workshops", href: "/workshops", icon: "bot" },
  { key: "daily-report", label: "Daily Report", href: "/daily-report", icon: "chat" },
  { key: "followups", label: "Follow-ups & Tasks", href: "/followups", icon: "check" },
  { key: "pipeline", label: "Sales Pipeline", href: "/pipeline", icon: "columns" },
  { key: "opportunities", label: "Opportunities", href: "/opportunities", icon: "trend" },
  { key: "team", label: "Team Management", href: "/team", icon: "team" },
  { key: "reports", label: "Reports & Analytics", href: "/reports", icon: "chart" },
  { key: "import-export", label: "Import / Export", href: "/import-export", icon: "swap" },
  { key: "settings", label: "Settings", href: "/settings", icon: "cog" },
];

/** Which sidebar modules a role sees. */
export function navForRole(role: string): NavItem[] {
  if (!isRole(role)) return [];
  const has = (p: Permission) => can(role, p);
  const fieldUser = has("prospects.create");
  const visible: Record<NavKey, boolean> = {
    dashboard: true,
    prospects: fieldUser,
    schools: has("prospects.viewAll") || has("team.view") || has("prospects.viewRegion"),
    visits: true,
    workshops: true,
    "daily-report": true,
    followups: true,
    pipeline: has("pipeline.view"),
    opportunities: true,
    team: has("team.view") || has("users.manage"),
    reports: has("reports.view"),
    "import-export": has("data.export") || has("data.import"),
    settings: has("settings.manage") || has("audit.view"),
  };
  return NAV_ITEMS.filter((item) => visible[item.key]);
}
