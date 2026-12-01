import { NextResponse } from "next/server";
import { getCurrentUser, getTeamIds } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { prospectScopeWhere } from "@/lib/scope";
import { audit } from "@/lib/audit";

const esc = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString() : String(v);
  // Guard against spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  if (!can(user.role, "data.export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const teamIds = await getTeamIds(user.id);
  const rows = await prisma.prospect.findMany({
    where: { AND: [prospectScopeWhere({ id: user.id, role: user.role, states: user.states }, teamIds), { isActive: true }] },
    include: {
      stage: true, leadSource: true, channel: true, assignedTo: { select: { name: true } },
      reportingManager: { select: { name: true } }, programmes: { include: { programme: true } },
    },
    orderBy: { crmId: "asc" },
  });
  const cols: [string, (p: (typeof rows)[number]) => unknown][] = [
    ["CRM ID", (p) => p.crmId], ["School Name", (p) => p.schoolName], ["Category", (p) => p.category], ["Type", (p) => p.schoolType],
    ["Phone", (p) => p.phone], ["Email", (p) => p.email], ["Website", (p) => p.website], ["Address", (p) => p.address],
    ["PIN", (p) => p.pinCode], ["Country", (p) => p.country], ["State", (p) => p.state], ["District", (p) => p.district],
    ["City", (p) => p.city], ["Area", (p) => p.area], ["Latitude", (p) => p.latitude], ["Longitude", (p) => p.longitude],
    ["Students", (p) => p.studentCount], ["Branches", (p) => p.branchCount], ["Grades", (p) => p.grades],
    ["Affiliation No", (p) => p.affiliationNo], ["Management", (p) => p.managementName],
    ["Principal", (p) => p.principalName], ["Principal Phone", (p) => p.principalPhone], ["Principal Email", (p) => p.principalEmail],
    ["Coordinator", (p) => p.coordinatorName], ["Coordinator Phone", (p) => p.coordinatorPhone], ["Coordinator Email", (p) => p.coordinatorEmail],
    ["Lead Source", (p) => p.leadSource?.name], ["Channel", (p) => p.channel?.name], ["Assigned To", (p) => p.assignedTo?.name],
    ["Reporting Manager", (p) => p.reportingManager?.name], ["Priority", (p) => p.priority], ["Stage", (p) => p.stage.name],
    ["Programmes", (p) => p.programmes.map((x) => x.programme.name).join("; ")], ["Estimated Potential", (p) => p.estimatedPotential],
    ["Remarks", (p) => p.remarks], ["Created", (p) => p.createdAt], ["Updated", (p) => p.updatedAt],
  ];
  const csv = [cols.map((c) => esc(c[0])).join(","), ...rows.map((r) => cols.map((c) => esc(c[1](r))).join(","))].join("\n");
  await audit(prisma, user.id, "export", "Prospect", null, { rows: rows.length });
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="prospects-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
