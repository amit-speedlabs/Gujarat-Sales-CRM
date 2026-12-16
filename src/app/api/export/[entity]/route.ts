import { KIND_WORKSHOP } from "@/lib/constants";
import { avgPerStudent, countRows, parseCounts } from "@/lib/won-details";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, getTeamIds } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { activityScopeWhere, prospectScopeWhere, type ScopeUser } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
import { formatStages } from "@/lib/nep-stages";
import { ACCOUNT_TYPE_LABELS, formatExams, typeParam, type AccountType } from "@/lib/account-type";
import { resolveRange } from "@/lib/format";
import { teamActivity } from "@/server/metrics";

type Range = ReturnType<typeof resolveRange>;
type Ctx = { su: ScopeUser; teamIds: string[]; range: Range; accountType?: AccountType };

const EXPORTS: Record<string, (c: Ctx) => Promise<string>> = {
  async prospects({ su, teamIds, accountType }) {
    const rows = await prisma.prospect.findMany({
      where: { AND: [prospectScopeWhere(su, teamIds), { isActive: true }, accountType ? { accountType } : {}] },
      include: { stage: true, leadSource: true, channel: true, assignedTo: { select: { name: true, email: true } }, reportingManager: { select: { name: true } }, programmes: { include: { programme: true } } },
      orderBy: { crmId: "asc" },
    });
    return toCsv(rows, [
      ["CRM ID", (p) => p.crmId], ["School Name", (p) => p.schoolName], ["Account Type", (p) => ACCOUNT_TYPE_LABELS[p.accountType] ?? p.accountType],
      ["Category", (p) => p.category], ["Type", (p) => p.schoolType], ["Exams", (p) => formatExams(p.exams, "; ")], ["Teaching Mode", (p) => p.deliveryMode],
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
  // Visits & meetings share one table; "meetings" stays as an alias for old links.
  async visits(args) { return activitiesCsv(args); },
  async meetings(args) { return activitiesCsv(args); },
  async workshops(args) { return activitiesCsv(args, KIND_WORKSHOP); },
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
      include: { prospect: { select: { crmId: true, schoolName: true, state: true, city: true, accountType: true } }, owner: { select: { name: true } }, lines: { include: { programme: true } } },
      orderBy: { oppId: "asc" },
    });
    return toCsv(rows, [
      ["OPP ID", (o) => o.oppId], ["Name", (o) => o.name], ["CRM ID", (o) => o.prospect.crmId], ["School", (o) => o.prospect.schoolName],
      ["State", (o) => o.prospect.state], ["City", (o) => o.prospect.city], ["Owner", (o) => o.owner.name], ["Stage", (o) => o.stage],
      ["Probability %", (o) => o.probability], ["Amount", (o) => o.amount], ["Weighted", (o) => Math.round((o.amount * o.probability) / 100)],
      ["Programmes", (o) => o.lines.map((l) => `${l.programme.name}: ${l.amount}`).join("; ")], ["Academic Year", (o) => o.academicYear],
      ["Expected Close", (o) => o.expectedCloseDate], ["Approval", (o) => o.approvalStatus], ["Closed", (o) => o.closedAt], ["Lost Reason", (o) => o.lostReason], ["Students Signed", (o) => o.studentsSigned], ["Signed Value", (o) => o.signedValue],
      ["Avg Price per Student", (o) => avgPerStudent(o.signedValue, o.studentsSigned)],
      ["Students by Grade / Course", (o) => countRows(parseCounts(o.wonStudents), o.prospect.accountType).map((r) => `${r.label}: ${r.students}`).join("; ")], ["Created", (o) => o.createdAt],
    ]);
  },
  async activity({ su, teamIds, range }) {
    const ids = can(su.role, "prospects.viewAll") ? (await prisma.user.findMany({ select: { id: true } })).map((u) => u.id) : teamIds;
    const rows = await teamActivity(ids, range.start, range.end);
    return toCsv(rows, [
      ["Salesperson", (r) => r.name], ["Role", (r) => r.role], ["Visits", (r) => r.visits], ["Places Visited", (r) => r.schoolsVisited],
      ["GPS Visits", (r) => r.gpsVisits], ["Meetings Held", (r) => r.meetingsHeld], ["Workshops Scheduled", (r) => r.workshopsScheduled], ["Workshops Conducted", (r) => r.workshopsDone], ["Tasks Done", (r) => r.tasksDone], ["Overdue Tasks", (r) => r.overdueTasks],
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
  const csv = await fn({ su: { id: user.id, role: user.role, states: user.states }, teamIds, range, accountType: typeParam(sp.get("type")) });
  await audit(prisma, user.id, "export", entity, null, { from: range.from, to: range.to });
  const suffix = ["prospects", "opportunities"].includes(entity) ? new Date().toISOString().slice(0, 10) : `${range.from}_to_${range.to}`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${entity}-${suffix}.csv"` },
  });
}

async function activitiesCsv({ su, teamIds, range }: { su: ScopeUser; teamIds: string[]; range: { start: Date; end: Date } }, kind?: string) {
  const rows = await prisma.meeting.findMany({
    where: { AND: [activityScopeWhere(su, teamIds, "ownerId"), { scheduledAt: { gte: range.start, lte: range.end } }, kind ? { kind } : {}] },
    include: {
      prospect: { select: { crmId: true, schoolName: true, city: true } }, owner: { select: { name: true } },
      reviewedBy: { select: { name: true } }, _count: { select: { attachments: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });
  return toCsv(rows, [
    ["Date", (m) => m.scheduledAt], ["Type", (m) => m.kind], ["Mode", (m) => m.mode], ["Status", (m) => m.status],
    ["Salesperson", (m) => m.owner.name], ["CRM ID", (m) => m.prospect.crmId], ["School", (m) => m.prospect.schoolName], ["City", (m) => m.prospect.city],
    ["Title", (m) => m.title], ["Purpose", (m) => m.meetingType], ["Agenda", (m) => m.agenda], ["Location / Link", (m) => m.location],
    ["Person Met / Attendees", (m) => m.attendees], ["Outcome", (m) => m.outcome], ["Notes", (m) => m.minutes], ["Next Steps", (m) => m.nextSteps],
    ["Completed", (m) => m.completedAt], ["Check-in Time", (m) => m.checkInAt], ["Check-in Lat", (m) => m.checkInLat], ["Check-in Lng", (m) => m.checkInLng],
    ["Accuracy (m)", (m) => m.checkInAcc], ["Check-out Time", (m) => m.checkOutAt], ["Photos", (m) => m._count.attachments],
    ["Reviewed By", (m) => m.reviewedBy?.name], ["Review", (m) => m.reviewComment],
    ["Workshop Topic", (m) => m.workshopTopic], ["Workshop Free/Paid", (m) => m.workshopFormat], ["Workshop Fee", (m) => m.workshopFee],
    ["Workshop Grades", (m) => m.workshopGrades], ["Students Attended", (m) => m.workshopStudents], ["Teachers Attended", (m) => m.workshopTeachers],
    ["Trainer", (m) => m.workshopTrainer], ["School Feedback", (m) => m.workshopFeedback],
  ]);
}
