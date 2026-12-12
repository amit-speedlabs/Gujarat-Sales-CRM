import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, getTeamIds } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere, prospectScopeWhere, type ScopeUser } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
import { formatStages } from "@/lib/nep-stages";
import { resolveRange } from "@/lib/format";
import { teamActivity } from "@/server/metrics";

type Range = ReturnType<typeof resolveRange>;
type Ctx = { su: ScopeUser; teamIds: string[]; range: Range };

const EXPORTS: Record<string, (c: Ctx) => Promise<string>> = {
  async prospects({ su, teamIds }) {
    const rows = await prisma.prospect.findMany({
      where: { AND: [prospectScopeWhere(su, teamIds), { isActive: true }] },
      include: { stage: true, leadSource: true, channel: true, assignedTo: { select: { name: true, email: true } }, reportingManager: { select: { name: true } }, programmes: { include: { programme: true } } },
      orderBy: { crmId: "asc" },
    });
    return toCsv(rows, [
      ["CRM ID", (p) => p.crmId], ["School Name", (p) => p.schoolName], ["Category", (p) => p.category], ["Type", (p) => p.schoolType],
      ["Phone", (p) => p.phone], ["Email", (p) => p.email], ["Website", (p) => p.website], ["Address", (p) => p.address],
      ["PIN", (p) => p.pinCode], ["Country", (p) => p.country], ["State", (p) => p.state], ["District", (p) => p.district],
      ["City", (p) => p.city], ["Area", (p) => p.area], ["Latitude", (p) => p.latitude], ["Longitude", (p) => p.longitude],
      ["Students", (p) => p.studentCount], ["Branches", (p) => p.branchCount], ["NEP Stages", (p) => formatStages(p.grades, "; ")],
      ["Affiliation No", (p) => p.affiliationNo], ["Management", (p) => p.managementName],
      ["Principal", (p) => p.principalName], ["Principal Phone", (p) => p.principalPhone], ["Principal Email", (p) => p.principalEmail],
      ["Coordinator", (p) => p.coordinatorName], ["Coordinator Phone", (p) => p.coordinatorPhone], ["Coordinator Email", (p) => p.coordinatorEmail],
      ["Medium", (p) => p.mediumOfInstruction], ["Established", (p) => p.establishedYear], ["Teachers", (p) => p.teacherCount],
      ["Fee Min", (p) => p.feeMin], ["Fee Max", (p) => p.feeMax], ["Facilities", (p) => p.facilities.split(",").filter(Boolean).join("; ")],
      ["Current Partners", (p) => p.currentPartners], ["Google Maps Link", (p) => p.mapsUrl],
      ["Lead Source", (p) => p.leadSource?.name], ["Channel", (p) => p.channel?.name], ["Assigned To", (p) => p.assignedTo?.name],
      ["Assigned To Email", (p) => p.assignedTo?.email], ["Reporting Manager", (p) => p.reportingManager?.name], ["Priority", (p) => p.priority],
      ["Stage", (p) => p.stage.name], ["Programmes", (p) => p.programmes.map((x) => x.programme.name).join("; ")],
      ["Estimated Potential", (p) => p.estimatedPotential], ["Remarks", (p) => p.remarks], ["Created", (p) => p.createdAt], ["Updated", (p) => p.updatedAt],
    ]);
  },
  async visits({ su, teamIds, range }) {
    const rows = await prisma.visit.findMany({
      where: { AND: [activityScopeWhere(su, teamIds, "userId"), { visitDate: { gte: range.start, lte: range.end } }] },
      include: { prospect: { select: { crmId: true, schoolName: true, city: true } }, user: { select: { name: true } }, _count: { select: { attachments: true } } },
      orderBy: { visitDate: "asc" },
    });
    return toCsv(rows, [
      ["Date", (v) => v.visitDate], ["Salesperson", (v) => v.user.name], ["CRM ID", (v) => v.prospect.crmId], ["School", (v) => v.prospect.schoolName],
      ["City", (v) => v.prospect.city], ["Visit Type", (v) => v.visitType], ["Purpose", (v) => v.purpose], ["Person Met", (v) => v.personMet],
      ["Designation", (v) => v.personMetRole], ["Outcome", (v) => v.outcome], ["Notes", (v) => v.notes], ["Next Steps", (v) => v.nextSteps],
      ["Check-in Time", (v) => v.checkInAt], ["Check-in Lat", (v) => v.checkInLat], ["Check-in Lng", (v) => v.checkInLng], ["Accuracy (m)", (v) => v.checkInAcc],
      ["Check-out Time", (v) => v.checkOutAt], ["Photos", (v) => v._count.attachments],
    ]);
  },
  async meetings({ su, teamIds, range }) {
    const rows = await prisma.meeting.findMany({
      where: { AND: [activityScopeWhere(su, teamIds, "ownerId"), { scheduledAt: { gte: range.start, lte: range.end } }] },
      include: { prospect: { select: { crmId: true, schoolName: true } }, owner: { select: { name: true } }, reviewedBy: { select: { name: true } } },
      orderBy: { scheduledAt: "asc" },
    });
    return toCsv(rows, [
      ["Scheduled", (m) => m.scheduledAt], ["Owner", (m) => m.owner.name], ["CRM ID", (m) => m.prospect.crmId], ["School", (m) => m.prospect.schoolName],
      ["Title", (m) => m.title], ["Type", (m) => m.meetingType], ["Mode", (m) => m.mode], ["Status", (m) => m.status], ["Attendees", (m) => m.attendees],
      ["Outcome", (m) => m.outcome], ["Minutes", (m) => m.minutes], ["Next Steps", (m) => m.nextSteps], ["Completed", (m) => m.completedAt],
      ["Reviewed By", (m) => m.reviewedBy?.name], ["Review", (m) => m.reviewComment],
    ]);
  },
  async followups({ su, teamIds, range }) {
    const rows = await prisma.followUp.findMany({
      where: { AND: [activityScopeWhere(su, teamIds, "assignedToId"), { dueAt: { gte: range.start, lte: range.end } }] },
      include: { prospect: { select: { crmId: true, schoolName: true } }, assignedTo: { select: { name: true } } },
      orderBy: { dueAt: "asc" },
    });
    return toCsv(rows, [
      ["Due", (f) => f.dueAt], ["Assigned To", (f) => f.assignedTo.name], ["CRM ID", (f) => f.prospect.crmId], ["School", (f) => f.prospect.schoolName],
      ["Title", (f) => f.title], ["Type", (f) => f.type], ["Priority", (f) => f.priority], ["Status", (f) => f.status], ["Completed", (f) => f.completedAt], ["Notes", (f) => f.notes],
    ]);
  },
  async opportunities({ su, teamIds }) {
    const rows = await prisma.opportunity.findMany({
      where: activityScopeWhere(su, teamIds, "ownerId"),
      include: { prospect: { select: { crmId: true, schoolName: true, state: true, city: true } }, owner: { select: { name: true } }, lines: { include: { programme: true } } },
      orderBy: { oppId: "asc" },
    });
    return toCsv(rows, [
      ["OPP ID", (o) => o.oppId], ["Name", (o) => o.name], ["CRM ID", (o) => o.prospect.crmId], ["School", (o) => o.prospect.schoolName],
      ["State", (o) => o.prospect.state], ["City", (o) => o.prospect.city], ["Owner", (o) => o.owner.name], ["Stage", (o) => o.stage],
      ["Probability %", (o) => o.probability], ["Amount", (o) => o.amount], ["Weighted", (o) => Math.round((o.amount * o.probability) / 100)],
      ["Programmes", (o) => o.lines.map((l) => `${l.programme.name}: ${l.amount}`).join("; ")], ["Academic Year", (o) => o.academicYear],
      ["Expected Close", (o) => o.expectedCloseDate], ["Approval", (o) => o.approvalStatus], ["Closed", (o) => o.closedAt], ["Lost Reason", (o) => o.lostReason], ["Created", (o) => o.createdAt],
    ]);
  },
  async activity({ su, teamIds, range }) {
    const ids = can(su.role, "prospects.viewAll") ? (await prisma.user.findMany({ select: { id: true } })).map((u) => u.id) : teamIds;
    const rows = await teamActivity(ids, range.start, range.end);
    return toCsv(rows, [
      ["Salesperson", (r) => r.name], ["Role", (r) => r.role], ["Visits", (r) => r.visits], ["Schools Visited", (r) => r.schoolsVisited],
      ["GPS Visits", (r) => r.gpsVisits], ["Meetings Held", (r) => r.meetingsHeld], ["Tasks Done", (r) => r.tasksDone], ["Overdue Tasks", (r) => r.overdueTasks],
      ["New Prospects", (r) => r.newProspects], ["Opportunities Created", (r) => r.oppsCreated], ["Open Pipeline", (r) => r.openPipeline], ["Won Value", (r) => r.wonValue],
    ]);
  },
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  if (!can(user.role, "data.export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { entity } = await params;
  const fn = EXPORTS[entity];
  if (!fn) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const sp = req.nextUrl.searchParams;
  const range = resolveRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined }, "month");
  const teamIds = await getTeamIds(user.id);
  const csv = await fn({ su: { id: user.id, role: user.role, states: user.states }, teamIds, range });
  await audit(prisma, user.id, "export", entity, null, { from: range.from, to: range.to });
  const suffix = ["prospects", "opportunities"].includes(entity) ? new Date().toISOString().slice(0, 10) : `${range.from}_to_${range.to}`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${entity}-${suffix}.csv"` },
  });
}
