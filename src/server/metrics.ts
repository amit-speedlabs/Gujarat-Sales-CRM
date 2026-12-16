import "server-only";
import { prisma } from "@/lib/db";
import { OPEN_OPP_STAGES } from "@/lib/opportunity";
import { FIELD_VISITS_DONE, MEETINGS_HELD, WORKSHOPS_HELD, WORKSHOPS_SCHEDULED } from "@/lib/activity";

export type ActivityRow = {
  userId: string;
  name: string;
  role: string;
  visits: number;
  schoolsVisited: number;
  gpsVisits: number;
  meetingsHeld: number;
  tasksDone: number;
  overdueTasks: number;
  newProspects: number;
  oppsCreated: number;
  openPipeline: number;
  wonValue: number;
  /** Workshops dated in the period (scheduled or conducted, not cancelled) and those conducted. */
  workshopsScheduled: number;
  workshopsDone: number;
};

/** Per-salesperson activity for a period. Overdue tasks and open pipeline are "as of now". */
export async function teamActivity(userIds: string[], start: Date, end: Date): Promise<ActivityRow[]> {
  const inUsers = { in: userIds };
  const range = { gte: start, lte: end };
  const [users, visits, visitSchools, gps, meetings, done, overdue, prospects, opps, open, won, wsBooked, wsDone] = await Promise.all([
    prisma.user.findMany({ where: { id: inUsers, isActive: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, ...FIELD_VISITS_DONE, scheduledAt: range }, _count: true }),
    prisma.meeting.groupBy({ by: ["ownerId", "prospectId"], where: { ownerId: inUsers, ...FIELD_VISITS_DONE, scheduledAt: range } }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, ...FIELD_VISITS_DONE, scheduledAt: range, checkInLat: { not: null } }, _count: true }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, ...MEETINGS_HELD, completedAt: range }, _count: true }),
    prisma.followUp.groupBy({ by: ["assignedToId"], where: { assignedToId: inUsers, status: "Done", completedAt: range }, _count: true }),
    prisma.followUp.groupBy({ by: ["assignedToId"], where: { assignedToId: inUsers, status: "Open", dueAt: { lt: new Date() } }, _count: true }),
    prisma.prospect.groupBy({ by: ["createdById"], where: { createdById: inUsers, createdAt: range, isActive: true }, _count: true }),
    prisma.opportunity.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, createdAt: range }, _count: true }),
    prisma.opportunity.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, stage: { in: OPEN_OPP_STAGES } }, _sum: { amount: true } }),
    prisma.opportunity.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, stage: "Won", closedAt: range }, _sum: { amount: true } }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, ...WORKSHOPS_SCHEDULED, scheduledAt: range }, _count: true }),
    prisma.meeting.groupBy({ by: ["ownerId"], where: { ownerId: inUsers, ...WORKSHOPS_HELD, scheduledAt: range }, _count: true }),
  ]);
  const count = <T extends { _count: number }>(rows: T[], key: keyof T, id: string) => rows.find((r) => r[key] === id)?._count ?? 0;
  return users.map((u) => ({
    userId: u.id,
    name: u.name,
    role: u.role,
    visits: count(visits, "ownerId", u.id),
    schoolsVisited: visitSchools.filter((v) => v.ownerId === u.id).length,
    gpsVisits: count(gps, "ownerId", u.id),
    meetingsHeld: count(meetings, "ownerId", u.id),
    tasksDone: count(done, "assignedToId", u.id),
    overdueTasks: count(overdue, "assignedToId", u.id),
    newProspects: count(prospects, "createdById", u.id),
    oppsCreated: count(opps, "ownerId", u.id),
    openPipeline: open.find((o) => o.ownerId === u.id)?._sum.amount ?? 0,
    wonValue: won.find((o) => o.ownerId === u.id)?._sum.amount ?? 0,
    workshopsScheduled: count(wsBooked, "ownerId", u.id),
    workshopsDone: count(wsDone, "ownerId", u.id),
  }));
}

/** Daily field-visit counts for the last `days` days (IST), oldest first. */
export async function visitTrend(userIds: string[] | null, days = 14) {
  const since = new Date(Date.now() - days * 864e5);
  const rows = await prisma.meeting.findMany({
    where: { ...FIELD_VISITS_DONE, scheduledAt: { gte: since }, ...(userIds ? { ownerId: { in: userIds } } : {}) },
    select: { scheduledAt: true },
  });
  const buckets = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5 + 330 * 60000).toISOString().slice(0, 10);
    buckets.set(d, 0);
  }
  for (const r of rows) {
    const d = new Date(r.scheduledAt.getTime() + 330 * 60000).toISOString().slice(0, 10);
    if (buckets.has(d)) buckets.set(d, buckets.get(d)! + 1);
  }
  return [...buckets.entries()].map(([date, count]) => ({ date, count }));
}
