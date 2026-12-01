import Link from "next/link";
import { PageHeader, Section, Empty } from "@/components/ui";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/roles";
import { formatDateTime } from "@/lib/format";
import { setFollowUpStatus } from "@/server/prospect-actions";

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view = "open" } = await searchParams;
  const { user, teamIds } = await getScope();
  const team = can(user.role, "team.view");
  const now = new Date();
  const where = {
    assignedToId: team ? { in: teamIds } : user.id,
    ...(view === "done" ? { status: "Done" } : { status: "Open" }),
    ...(view === "overdue" ? { dueAt: { lt: now } } : {}),
  };
  const items = await prisma.followUp.findMany({
    where, orderBy: { dueAt: view === "done" ? "desc" : "asc" }, take: 200,
    include: { prospect: { select: { id: true, schoolName: true, city: true } }, assignedTo: { select: { name: true } } },
  });
  const tabs = [["open", "Open"], ["overdue", "Overdue"], ["done", "Completed"]];
  return (
    <>
      <PageHeader title="Follow-ups & Tasks" subtitle={team ? "Your team's follow-ups" : "Your follow-ups"} />
      <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:inline-flex">
        {tabs.map(([k, label]) => (
          <Link key={k} href={`?view=${k}`} className={`flex-1 rounded-md px-3 py-1.5 text-center ${view === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>
        ))}
      </div>
      <Section title={`${items.length} item${items.length === 1 ? "" : "s"}`}>
        {items.length === 0 ? <Empty>Nothing here. Schedule follow-ups from a school&apos;s page.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {items.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div>
                  <div className="font-medium">{f.title}</div>
                  <div className="text-xs text-slate-500">
                    <Link href={`/prospects/${f.prospect.id}`} className="hover:text-brand-600">{f.prospect.schoolName}</Link>
                    {" · "}{f.type} · <span className={f.status === "Open" && f.dueAt < now ? "text-rose-600" : ""}>{formatDateTime(f.dueAt)}</span>
                    {team && ` · ${f.assignedTo.name}`}
                  </div>
                </div>
                {f.status === "Open" && (
                  <form action={setFollowUpStatus} className="flex gap-1">
                    <input type="hidden" name="id" value={f.id} />
                    <button name="status" value="Done" className="btn-secondary px-2 py-1 text-xs">Done</button>
                    <button name="status" value="Cancelled" className="btn-ghost px-2 py-1 text-xs">Cancel</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
