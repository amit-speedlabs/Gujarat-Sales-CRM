import "server-only";
import { prisma } from "@/lib/db";
import { KIND_MEETING, KIND_VISIT, KIND_WORKSHOP } from "@/lib/constants";
import { endOfIstDay, formatTime, startOfIstDay } from "@/lib/format";
import { dayLabel, shiftDate, type DailyReport } from "@/lib/daily-report";
import { ROLES, isRole } from "@/lib/roles";

const isImage = (a: { mimeType: string }) => a.mimeType.startsWith("image/");

/**
 * Everything one rep did on one IST day. Counts match the dashboards:
 * field visits by their visit time (scheduledAt), meetings by when they were completed.
 */
export async function getDailyReport(repId: string, date: string): Promise<DailyReport | null> {
  const rep = await prisma.user.findUnique({ where: { id: repId }, select: { name: true, role: true } });
  if (!rep) return null;
  const day = { gte: startOfIstDay(date), lte: endOfIstDay(date) };
  const next = shiftDate(date, 1);
  const nextDay = { gte: startOfIstDay(next), lte: endOfIstDay(next) };
  const school = { select: { schoolName: true, city: true } };

  const [done, planned, newSchools, moves, newDeals, closedDeals, tasksDone, tomorrowActs, tomorrowTasks, overdueTasks] = await Promise.all([
    prisma.meeting.findMany({
      where: {
        ownerId: repId, status: "Completed",
        OR: [{ kind: { in: [KIND_VISIT, KIND_WORKSHOP] }, scheduledAt: day }, { kind: KIND_MEETING, completedAt: day }],
      },
      include: { prospect: school, attachments: { select: { mimeType: true } } },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.meeting.findMany({
      where: { ownerId: repId, scheduledAt: day, status: { in: ["Scheduled", "Cancelled"] } },
      include: { prospect: school },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.prospect.findMany({
      where: { createdById: repId, createdAt: day, mergedIntoId: null },
      select: { schoolName: true, city: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.statusHistory.findMany({
      where: { changedById: repId, createdAt: day, fromStageId: { not: null } },
      include: { prospect: { select: { schoolName: true } }, fromStage: { select: { name: true } }, toStage: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.opportunity.findMany({
      where: { ownerId: repId, createdAt: day },
      include: { prospect: { select: { schoolName: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.opportunity.findMany({
      where: { ownerId: repId, closedAt: day, stage: { in: ["Won", "Lost"] } },
      include: { prospect: { select: { schoolName: true } } },
      orderBy: { closedAt: "asc" },
    }),
    prisma.followUp.count({ where: { assignedToId: repId, status: "Done", completedAt: day } }),
    prisma.meeting.findMany({
      where: { ownerId: repId, status: "Scheduled", scheduledAt: nextDay },
      include: { prospect: school },
      orderBy: { scheduledAt: "asc" },
    }),
    prisma.followUp.findMany({
      where: { assignedToId: repId, status: "Open", dueAt: nextDay },
      include: { prospect: { select: { schoolName: true } } },
      orderBy: { dueAt: "asc" },
    }),
    prisma.followUp.count({ where: { assignedToId: repId, status: "Open", dueAt: { lt: startOfIstDay(next) } } }),
  ]);

  const tomorrow = [
    ...tomorrowActs.map((m) => ({ at: m.scheduledAt, time: formatTime(m.scheduledAt), what: `${m.kind} · ${m.meetingType}`, school: m.prospect.schoolName })),
    ...tomorrowTasks.map((f) => ({ at: f.dueAt, time: null as string | null, what: `${f.type}: ${f.title}`, school: f.prospect.schoolName })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime()).map(({ at: _at, ...rest }) => rest);

  return {
    date,
    dateLabel: dayLabel(date),
    repName: rep.name,
    repRole: isRole(rep.role) ? ROLES[rep.role] : rep.role,
    done: done.map((m) => ({
      kind: m.kind, mode: m.mode,
      purpose: m.kind === KIND_WORKSHOP ? `${m.title}${m.workshopStudents ? ` · ${m.workshopStudents} students` : ""}` : m.meetingType,
      school: m.prospect.schoolName, city: m.prospect.city,
      time: formatTime(m.checkInAt ?? m.scheduledAt),
      outcome: m.outcome, notes: m.minutes, nextSteps: m.nextSteps,
      photos: m.attachments.filter(isImage).length,
    })),
    missed: planned.map((m) => ({ kind: m.kind, school: m.prospect.schoolName, time: formatTime(m.scheduledAt), status: m.status })),
    newSchools: newSchools.map((p) => ({ school: p.schoolName, city: p.city })),
    stageMoves: moves.map((h) => ({ school: h.prospect.schoolName, from: h.fromStage?.name ?? null, to: h.toStage.name })),
    newDeals: newDeals.map((o) => ({ name: o.name, school: o.prospect.schoolName, amount: o.amount, stage: o.stage })),
    closedDeals: closedDeals.map((o) => ({ name: o.name, school: o.prospect.schoolName, amount: o.amount, won: o.stage === "Won" })),
    tasksDone,
    tomorrow,
    tomorrowLabel: dayLabel(next),
    overdueTasks,
  };
}
