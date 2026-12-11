import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, PageHeader, Section } from "@/components/ui";
import { AttachmentGallery } from "@/components/Attachments";
import { CheckOutButton } from "@/components/CheckOutButton";
import { getScope } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canViewProspect } from "@/lib/scope";
import { formatDateTime, mapsLink } from "@/lib/format";

export default async function VisitDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ logged?: string }> }) {
  const { id } = await params;
  const { logged } = await searchParams;
  const { user, scopeUser, teamIds } = await getScope();
  const v = await prisma.visit.findUnique({
    where: { id },
    include: {
      prospect: true, user: { select: { id: true, name: true } },
      attachments: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!v) notFound();
  const visible = teamIds.includes(v.userId) || canViewProspect(scopeUser, teamIds, v.prospect);
  if (!visible) notFound();
  const inMap = mapsLink(v.checkInLat, v.checkInLng);
  const outMap = mapsLink(v.checkOutLat, v.checkOutLng);
  const follow = v.followUpId ? await prisma.followUp.findUnique({ where: { id: v.followUpId } }) : null;
  const minutes = v.checkInAt && v.checkOutAt ? Math.round((+v.checkOutAt - +v.checkInAt) / 60000) : null;

  return (
    <>
      {logged && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Visit saved.{follow && " Follow-up scheduled."}</div>}
      <PageHeader
        title={v.prospect.schoolName}
        subtitle={`${v.visitType} · ${formatDateTime(v.visitDate)} · ${v.user.name}`}
        actions={<>
          {v.userId === user.id && v.checkInAt && !v.checkOutAt && <CheckOutButton visitId={v.id} />}
          <Link href={`/prospects/${v.prospectId}`} className="btn-secondary">Open school</Link>
        </>}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Visit report">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Purpose" value={v.purpose} />
              <Field label="Outcome" value={v.outcome} />
              <Field label="Person met" value={[v.personMet, v.personMetRole].filter(Boolean).join(", ")} />
              <Field label="Next follow-up" value={follow && `${follow.type} · ${formatDateTime(follow.dueAt)} (${follow.status})`} />
              <div className="sm:col-span-2"><Field label="Discussion notes" value={v.notes && <span className="whitespace-pre-line">{v.notes}</span>} /></div>
              <div className="sm:col-span-2"><Field label="Next steps" value={v.nextSteps && <span className="whitespace-pre-line">{v.nextSteps}</span>} /></div>
            </dl>
          </Section>
          <Section title={`Photos & files (${v.attachments.length})`}>
            <AttachmentGallery files={v.attachments} />
          </Section>
        </div>
        <Section title="Location">
          <dl className="space-y-3">
            <Field label="Check-in" value={v.checkInAt ? <>{formatDateTime(v.checkInAt)}{inMap && <> · <a className="text-brand-600 hover:underline" href={inMap} target="_blank" rel="noreferrer">map</a></>}{v.checkInAcc != null && <span className="text-xs text-slate-500"> (±{Math.round(v.checkInAcc)} m)</span>}</> : <span className="text-amber-700">No GPS check-in</span>} />
            <Field label="Check-out" value={v.checkOutAt && <>{formatDateTime(v.checkOutAt)}{outMap && <> · <a className="text-brand-600 hover:underline" href={outMap} target="_blank" rel="noreferrer">map</a></>}</>} />
            <Field label="Time at school" value={minutes != null && `${minutes} min`} />
            <Field label="School address" value={[v.prospect.address, v.prospect.area, v.prospect.city].filter(Boolean).join(", ")} />
          </dl>
        </Section>
      </div>
    </>
  );
}
