import Link from "next/link";
import { PageHeader, PendingSpec, Section, Empty } from "@/components/ui";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

export default async function MeetingsPage() {
  const { teamIds } = await getScope();
  const meetings = await prisma.followUp.findMany({
    where: { type: "Meeting", assignedToId: { in: teamIds } },
    orderBy: { dueAt: "desc" }, take: 100,
    include: { prospect: { select: { id: true, schoolName: true } }, assignedTo: { select: { name: true } } },
  });
  return (
    <>
      <PageHeader title="Meetings" subtitle="Meetings scheduled with schools" />
      <PendingSpec module="Meetings">Until the meetings spec arrives, this lists follow-ups of type &ldquo;Meeting&rdquo;. Schedule one from a school&apos;s page.</PendingSpec>
      <Section title="Meetings">
        {meetings.length === 0 ? <Empty>No meetings scheduled.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {meetings.map((m) => (
              <li key={m.id} className="py-2.5 text-sm">
                <Link href={`/prospects/${m.prospect.id}`} className="font-medium hover:text-brand-600">{m.prospect.schoolName}</Link>
                <div className="text-xs text-slate-500">{m.title} · {formatDateTime(m.dueAt)} · {m.assignedTo.name} · {m.status}</div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
