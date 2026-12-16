import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Empty, PageHeader, Section, StageBadge, StatCard, TypeTabs } from "@/components/ui";
import { ACCOUNT_TYPE_PLURALS, typeParam } from "@/lib/account-type";
import { ActivityTable, TrendBars } from "@/components/ActivityTable";
import { RangeFilter } from "@/components/RangeFilter";
import { Icon } from "@/components/Icon";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, ROLES, isRole } from "@/lib/roles";
import { activityScopeWhere, prospectScopeWhere } from "@/lib/scope";
import { OPEN_OPP_STAGES } from "@/lib/opportunity";
import { endOfIstDay, formatDateTime, formatINR, formatTime, istDateString, resolveRange, startOfIstDay } from "@/lib/format";
import { teamActivity, visitTrend } from "@/server/metrics";
import { scheduledUntil } from "@/lib/workshop";
import { activityHref, activityLabel, FIELD_VISITS_DONE, WORKSHOPS_HELD, WORKSHOPS_SCHEDULED } from "@/lib/activity";

type P = { denied?: string; from?: string; to?: string; type?: string };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<P> }) {
  const params = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const tier = can(user.role, "prospects.viewAll") ? "org" : can(user.role, "team.view") ? "team" : "field";
  const range = resolveRange(params, "month");
  const today = istDateString();
  const todayStart = startOfIstDay(today);
  const todayEnd = endOfIstDay(today);
  const weekEnd = new Date(todayEnd.getTime() + 6 * 864e5);

  // School / Coaching switch: narrows every figure that belongs to a school or institute.
  const accountType = typeParam(params.type);
  const byType = accountType ? { prospect: { accountType } } : {};
  const pScope: Prisma.ProspectWhereInput = { AND: [prospectScopeWhere(scopeUser, teamIds), { isActive: true }, accountType ? { accountType } : {}] };
  const mine = tier === "field";
  const meetingScope = { AND: [mine ? { ownerId: user.id } : activityScopeWhere(scopeUser, teamIds, "ownerId"), byType] };
  const taskScope = { AND: [mine ? { assignedToId: user.id } : activityScopeWhere(scopeUser, teamIds, "assignedToId"), byType] };
  const oppScope = { AND: [mine ? { ownerId: user.id } : activityScopeWhere(scopeUser, teamIds, "ownerId"), byType] };
  const noun = accountType ? ACCOUNT_TYPE_PLURALS[accountType] : "Schools & institutes";

  const [byType2, stages, byStage, totalProspects, hot, newInRange, visitsToday, visitsRange, meetingsToday, tasksDue, overdueCount, openOpps, wonRange, recent] = await Promise.all([
    prisma.prospect.groupBy({ by: ["accountType"], where: pScope, _count: true }),
    prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.prospect.groupBy({ by: ["stageId"], where: pScope, _count: true }),
    prisma.prospect.count({ where: pScope }),
    prisma.prospect.count({ where: { AND: [pScope, { priority: "Hot" }] } }),
    prisma.prospect.count({ where: { AND: [pScope, { createdAt: { gte: range.start, lte: range.end } }] } }),
    prisma.meeting.count({ where: { AND: [meetingScope, FIELD_VISITS_DONE, { scheduledAt: { gte: todayStart, lte: todayEnd } }] } }),
    prisma.meeting.count({ where: { AND: [meetingScope, FIELD_VISITS_DONE, { scheduledAt: { gte: range.start, lte: range.end } }] } }),
    prisma.meeting.findMany({
      where: { AND: [meetingScope, { status: "Scheduled", scheduledAt: { gte: todayStart, lte: mine ? weekEnd : todayEnd } }] },
      orderBy: { scheduledAt: "asc" }, take: 8,
      include: { prospect: { select: { schoolName: true } }, owner: { select: { name: true } } },
    }),
    prisma.followUp.findMany({
      where: { AND: [taskScope, { status: "Open", dueAt: { lte: todayEnd } }] },
      orderBy: { dueAt: "asc" }, take: 8,
      include: { prospect: { select: { id: true, schoolName: true } }, assignedTo: { select: { name: true } } },
    }),
    prisma.followUp.count({ where: { AND: [taskScope, { status: "Open", dueAt: { lt: todayStart } }] } }),
    prisma.opportunity.findMany({ where: { AND: [oppScope, { stage: { in: OPEN_OPP_STAGES } }] }, select: { amount: true, probability: true } }),
    prisma.opportunity.aggregate({ where: { AND: [oppScope, { stage: "Won", closedAt: { gte: range.start, lte: range.end } }] }, _sum: { amount: true }, _count: true }),
    prisma.statusHistory.findMany({
      where: { prospect: pScope }, orderBy: { createdAt: "desc" }, take: 6,
      include: { prospect: { select: { id: true, schoolName: true } }, toStage: true, changedBy: { select: { name: true } } },
    }),
  ]);
  const inRange = { scheduledAt: { gte: range.start, lte: range.end } };
  const wsUntil = scheduledUntil(range.to, today);
  const [wsScheduled, wsDone, wsUpcoming] = await Promise.all([
    prisma.meeting.count({ where: { AND: [meetingScope, WORKSHOPS_SCHEDULED, { scheduledAt: { gte: range.start, lte: endOfIstDay(wsUntil) } }] } }),
    prisma.meeting.count({ where: { AND: [meetingScope, WORKSHOPS_HELD, inRange] } }),
    prisma.meeting.count({ where: { AND: [meetingScope, { kind: "Workshop", status: "Scheduled", scheduledAt: { gte: todayStart } }] } }),
  ]);
  const wsQuery = `from=${range.from}&to=${range.to}`;
  const typeCount = (t: string) => byType2.find((b) => b.accountType === t)?._count ?? 0;
  const typeHint = accountType ? "" : `${typeCount("School")} schools · ${typeCount("Coaching")} coaching · `;
  const pipeline = openOpps.reduce((a, o) => a + o.amount, 0);
  const weighted = openOpps.reduce((a, o) => a + (o.amount * o.probability) / 100, 0);
  const wonStage = stages.find((s) => s.isWon);
  const wonSchools = byStage.find((b) => b.stageId === wonStage?.id)?._count ?? 0;
  const maxStage = Math.max(1, ...byStage.map((b) => b._count));

  // Team / org extras
  const [activity, approvals, toReview, trend, byState, byChannel] = await Promise.all([
    tier === "field" ? Promise.resolve([]) : teamActivity(
      tier === "org" ? (await prisma.user.findMany({ where: { isActive: true, role: { in: ["SALES_EXEC", "BDM", "ASM", "RSM", "STATE_HEAD"] } }, select: { id: true } })).map((u) => u.id) : teamIds.filter((id) => id !== user.id),
      range.start, range.end,
    ),
    can(user.role, "opportunities.approve")
      ? prisma.opportunity.findMany({ where: { AND: [activityScopeWhere(scopeUser, teamIds, "ownerId"), byType, { approvalStatus: "Pending", NOT: { ownerId: user.id } }] }, include: { prospect: { select: { schoolName: true } }, owner: { select: { name: true } } }, orderBy: { amount: "desc" }, take: 100 })
      : Promise.resolve([]),
    can(user.role, "meetings.review") ? prisma.meeting.count({ where: { AND: [activityScopeWhere(scopeUser, teamIds, "ownerId"), byType, { status: "Completed", reviewedById: null, NOT: { ownerId: user.id } }] } }) : Promise.resolve(0),
    tier === "field" ? Promise.resolve([]) : visitTrend(tier === "org" ? null : teamIds, 14),
    tier === "org" ? prisma.prospect.groupBy({ by: ["state"], where: pScope, _count: true }) : Promise.resolve([]),
    tier === "org" ? prisma.prospect.groupBy({ by: ["channelId"], where: pScope, _count: true }) : Promise.resolve([]),
  ]);
  const channels = tier === "org" ? await prisma.channel.findMany() : [];
  const wonByState = tier === "org" && wonStage ? await prisma.prospect.groupBy({ by: ["state"], where: { AND: [pScope, { stageId: wonStage.id }] }, _count: true }) : [];
  const wonByChannel = tier === "org" && wonStage ? await prisma.prospect.groupBy({ by: ["channelId"], where: { AND: [pScope, { stageId: wonStage.id }] }, _count: true }) : [];

  const scopeLabel = tier === "org" ? "organisation-wide" : tier === "team" ? "your team" : "your work";
  return (
    <>
      {params.denied && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">You don&apos;t have access to that page.</div>}
      <PageHeader
        title={`Hello, ${user.name.split(" ")[0]}`}
        subtitle={`${isRole(user.role) ? ROLES[user.role] : user.role} dashboard · ${scopeLabel}`}
        actions={<>
          <Link href="/daily-report" className="btn-secondary"><Icon name="chat" /> {tier === "field" ? "Share daily report" : "Daily reports"}</Link>
          {can(user.role, "prospects.edit") && <>
          <Link href="/visits/new" className="btn-secondary"><Icon name="map" /> Log visit</Link>
          <Link href="/visits/new?kind=meeting" className="btn-secondary"><Icon name="users" /> Meeting</Link>
          <Link href="/workshops/new" className="btn-secondary"><Icon name="bot" /> Workshop</Link>
          <Link href="/prospects/new" className="btn-primary"><Icon name="plus" /> Add New Prospect</Link>
          </>}
        </>}
      />

      <TypeTabs className="mb-3" current={accountType} href={(t) => {
        const sp = new URLSearchParams();
        if (params.from) sp.set("from", range.from);
        if (params.to) sp.set("to", range.to);
        if (t) sp.set("type", t);
        return `/?${sp}`;
      }} />
      {tier !== "field" && <RangeFilter basePath="/" from={range.from} to={range.to} extra={{ type: accountType }} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tier === "field" ? (
          <>
            <StatCard label="Visits today" value={visitsToday} hint={`${visitsRange} this month`} href="/visits?view=done" />
            <StatCard label="Workshops scheduled" value={wsScheduled} hint={`for this month · ${wsUpcoming} upcoming`} href="/workshops?view=upcoming" />
            <StatCard label="Workshops completed" value={wsDone} hint={wsScheduled ? `${Math.round((wsDone / wsScheduled) * 100)}% of scheduled this month` : "this month"} href={`/workshops?view=done&${wsQuery}`} />
            <StatCard label="Tasks due today" value={tasksDue.length} hint={overdueCount ? `${overdueCount} overdue` : "none overdue"} href="/followups" />
            <StatCard label="My pipeline" value={formatINR(pipeline)} hint={`weighted ${formatINR(weighted)}`} href="/opportunities" />
            <StatCard label="Won this month" value={formatINR(wonRange._sum.amount ?? 0)} hint={`${wonRange._count} deals`} />
            <StatCard label="My prospects" value={totalProspects} hint={`${typeHint}${newInRange} new this month`} href={`/prospects${accountType ? `?type=${accountType}` : ""}`} />
            <StatCard label="Hot leads" value={hot} href="/prospects?priority=Hot" />
          </>
        ) : (
          <>
            <StatCard label={noun} value={totalProspects} hint={`${typeHint}${newInRange} new in period`} href={`/schools${accountType ? `?type=${accountType}` : ""}`} />
            <StatCard label="Visits" value={visitsRange} hint={`${visitsToday} today`} href="/visits" />
            <StatCard label="Workshops scheduled" value={wsScheduled} hint={`${wsUntil !== range.to ? "this month" : "in period"} · ${wsUpcoming} upcoming`} href="/workshops?view=upcoming" />
            <StatCard label="Workshops completed" value={wsDone} hint={wsScheduled ? `${Math.round((wsDone / wsScheduled) * 100)}% of scheduled` : "in period"} href={`/workshops?view=done&${wsQuery}`} />
            <StatCard label="Open pipeline" value={formatINR(pipeline)} hint={`weighted ${formatINR(weighted)}`} href="/opportunities" />
            <StatCard label="Won in period" value={formatINR(wonRange._sum.amount ?? 0)} hint={`${wonRange._count} deals`} href="/opportunities?view=won" />
            <StatCard label="Overdue follow-ups" value={overdueCount} href="/followups?view=overdue" />
            <StatCard label="Converted" value={wonSchools} hint={totalProspects ? `${Math.round((wonSchools / totalProspects) * 100)}% conversion` : undefined} />
            {can(user.role, "opportunities.approve") && <StatCard label="Approvals pending" value={approvals.length} href="/opportunities?view=all&approval=Pending" />}
            {can(user.role, "meetings.review") && <StatCard label="Visits & meetings to review" value={toReview} href="/visits?view=review" />}
          </>
        )}
      </div>

      {tier !== "field" && (
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <Section title={tier === "org" ? "Field team activity" : "Team activity"} actions={<Link href={`/reports?from=${range.from}&to=${range.to}${accountType ? `&type=${accountType}` : ""}`} className="text-xs font-medium text-brand-600">Full report</Link>}>
              {activity.length ? <ActivityTable rows={activity} from={range.from} to={range.to} /> : <Empty>No team members yet.</Empty>}
            </Section>
          </div>
          <Section title="Visits, last 14 days"><TrendBars data={trend} label="Visits per day over the last 14 days" /></Section>
        </div>
      )}

      {tier === "org" && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Section title="State-wise">
            <div className="scroll-x overflow-x-auto"><table className="min-w-full text-sm"><thead><tr><th className="th">State</th><th className="th text-right">Count</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{byState.sort((a, b) => b._count - a._count).map((s) => {
                const w = wonByState.find((x) => x.state === s.state)?._count ?? 0;
                return <tr key={s.state ?? "-"}><td className="td">{s.state ?? "Not set"}</td><td className="td text-right">{s._count}</td><td className="td text-right">{w}</td><td className="td text-right">{Math.round((w / s._count) * 100)}%</td></tr>;
              })}</tbody></table></div>
          </Section>
          <Section title="Channel-wise">
            <div className="scroll-x overflow-x-auto"><table className="min-w-full text-sm"><thead><tr><th className="th">Channel</th><th className="th text-right">Count</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{byChannel.sort((a, b) => b._count - a._count).map((s) => {
                const w = wonByChannel.find((x) => x.channelId === s.channelId)?._count ?? 0;
                return <tr key={s.channelId ?? "-"}><td className="td">{channels.find((c) => c.id === s.channelId)?.name ?? "Not set"}</td><td className="td text-right">{s._count}</td><td className="td text-right">{w}</td><td className="td text-right">{Math.round((w / s._count) * 100)}%</td></tr>;
              })}</tbody></table></div>
          </Section>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Pipeline by stage" actions={can(user.role, "pipeline.view") && <Link href="/pipeline" className="text-xs font-medium text-brand-600">Open pipeline</Link>}>
            <ul className="space-y-2">
              {stages.map((s) => {
                const c = byStage.find((b) => b.stageId === s.id)?._count ?? 0;
                return (
                  <li key={s.id} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_3rem]">
                    <span className="truncate text-slate-600">{s.name}</span>
                    <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(c / maxStage) * 100}%` }} /></div>
                    <span className="text-right font-medium tabular-nums">{c}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
        <div className="space-y-6">
          {approvals.length > 0 && (
            <Section title="Awaiting your approval">
              <ul className="space-y-3">
                {approvals.slice(0, 5).map((o) => (
                  <li key={o.id} className="text-sm">
                    <Link href={`/opportunities/${o.id}`} className="font-medium hover:text-brand-600">{o.prospect.schoolName}</Link>
                    <div className="text-xs text-slate-500">{formatINR(o.amount)} · {o.owner.name}</div>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title={mine ? "Planned visits, meetings & workshops this week" : "Planned visits, meetings & workshops today"} actions={<Link href="/visits?view=upcoming" className="text-xs font-medium text-brand-600">All</Link>}>
            {meetingsToday.length === 0 ? <Empty>Nothing scheduled.</Empty> : (
              <ul className="space-y-3">
                {meetingsToday.map((m) => (
                  <li key={m.id} className="text-sm">
                    <Link href={activityHref(m)} className="font-medium hover:text-brand-600">{m.prospect.schoolName}</Link>
                    <div className="text-xs text-slate-500">{mine ? formatDateTime(m.scheduledAt) : formatTime(m.scheduledAt)} · {activityLabel(m)} · {m.meetingType}{!mine && ` · ${m.owner.name}`}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Follow-ups due" actions={<Link href="/followups" className="text-xs font-medium text-brand-600">All tasks</Link>}>
            {tasksDue.length === 0 ? <Empty>Nothing due today.</Empty> : (
              <ul className="space-y-3">
                {tasksDue.map((f) => (
                  <li key={f.id} className="text-sm">
                    <Link href={`/prospects/${f.prospect.id}`} className="font-medium hover:text-brand-600">{f.title}</Link>
                    <div className={`text-xs ${f.dueAt < todayStart ? "text-rose-600" : "text-slate-500"}`}>{f.prospect.schoolName} · {formatDateTime(f.dueAt)}{!mine && ` · ${f.assignedTo.name}`}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Recent status changes">
            {recent.length === 0 ? <Empty>No activity yet.</Empty> : (
              <ul className="space-y-3">
                {recent.map((r) => (
                  <li key={r.id} className="text-sm">
                    <Link href={`/prospects/${r.prospect.id}`} className="font-medium hover:text-brand-600">{r.prospect.schoolName}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"><StageBadge name={r.toStage.name} color={r.toStage.color} /> {r.changedBy.name} · {formatDateTime(r.createdAt)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
