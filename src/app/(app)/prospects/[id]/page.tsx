import Link from "next/link";
import { activityHref, activityLabel } from "@/lib/activity";
import { Field, PageHeader, PriorityBadge, Section, StageBadge, Empty, TypeBadge } from "@/components/ui";
import { FollowUpForm, ReassignForm, StatusChangeForm } from "@/components/ProspectActions";
import { AttachmentGallery, UploadForm } from "@/components/Attachments";
import { Icon } from "@/components/Icon";
import { CompletenessMeter, KeyFacts, LocationCard, PeopleList } from "@/components/SchoolProfile";
import { whatsappLink } from "@/lib/school-profile";
import { can } from "@/lib/roles";
import { formatDate, formatDateTime, formatINR, formatTime } from "@/lib/format";
import { formatStages } from "@/lib/nep-stages";
import { formatExams, wordsFor } from "@/lib/account-type";
import { avgPerStudent, wonSummary } from "@/lib/won-details";
import { setFollowUpStatus } from "@/server/prospect-actions";
import { getAssignableUsers, getMasterData, getProspectForView } from "@/server/queries";

export default async function ProspectDetailPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ merged?: string }> }) {
  const { id } = await params;
  const { merged } = await searchParams;
  const { prospect: p, user, scopeUser, teamIds, canEdit } = await getProspectForView(id);
  const [{ stages }, assignable] = await Promise.all([getMasterData(), getAssignableUsers(scopeUser, teamIds)]);
  const editable = canEdit && p.isActive;
  const w = wordsFor(p.accountType);
  const coaching = p.accountType === "Coaching";
  const people = [
    ...(p.principalName ? [{ name: p.principalName, role: w.head, phone: p.principalPhone, email: p.principalEmail, decisionMaker: true }] : []),
    ...(p.coordinatorName ? [{ name: p.coordinatorName, role: w.coordinator, phone: p.coordinatorPhone, email: p.coordinatorEmail }] : []),
    ...p.contacts.map((c) => ({ name: c.name, role: c.designation ?? "Contact", department: c.department, phone: c.phone, email: c.email, decisionMaker: c.isDecisionMaker })),
  ];

  // Phone quick actions: the number most likely to reach a decision maker.
  const callNumber = (p.principalPhone || p.phone || people.find((x) => x.phone)?.phone || "").replace(/\s/g, "");
  const wa = whatsappLink(p.principalPhone || p.phone || people.find((x) => x.phone)?.phone);
  const directions = p.latitude != null && p.longitude != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`
    : p.mapsUrl ?? null;

  return (
    <>
      {merged && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Merged {merged} into this record. Its history, visits & meetings, follow-ups and contacts now live here.
        </div>
      )}
      {p.mergedInto && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This record was merged into <Link className="font-medium underline" href={`/prospects/${p.mergedInto.id}`}>{p.mergedInto.crmId} · {p.mergedInto.schoolName}</Link> and is read-only.
        </div>
      )}
      <PageHeader
        title={p.schoolName}
        subtitle={[p.crmId, coaching ? formatExams(p.exams, " / ") || null : p.category, p.studentCount ? `${p.studentCount.toLocaleString("en-IN")} students` : null, [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
        actions={
          <>
            {editable && can(user.role, "prospects.merge") && (
              <Link href={`/prospects/${p.id}/merge`} className="btn-secondary"><Icon name="merge" /> Merge duplicate</Link>
            )}
            {editable && <Link href={`/prospects/${p.id}/edit`} className="btn-primary">Edit prospect</Link>}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <TypeBadge type={p.accountType} />
        <StageBadge name={p.stage.name} color={p.stage.color} />
        <PriorityBadge priority={p.priority} />
        <span className="text-xs text-slate-500">Owner: {p.assignedTo?.name ?? "Unassigned"}{p.reportingManager ? ` · Manager: ${p.reportingManager.name}` : ""}</span>
      </div>

      <div className="-mt-2 mb-6 grid grid-cols-4 gap-2 md:hidden">
        <QuickAction href={callNumber ? `tel:${callNumber}` : undefined} icon="phone" label="Call" />
        <QuickAction href={wa ?? undefined} icon="chat" label="WhatsApp" external />
        <QuickAction href={editable ? `/visits/new?prospect=${p.id}` : undefined} icon="map" label="Log visit" />
        <QuickAction href={directions ?? undefined} icon="pin" label="Directions" external />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title={w.profile}>
            <KeyFacts p={p} />
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={`${w.Noun} phone`} value={p.phone && <a className="text-brand-600 hover:underline" href={`tel:${p.phone.replace(/\s/g, "")}`}>{p.phone}</a>} />
              <Field label={`${w.Noun} email`} value={p.email && <a className="text-brand-600 hover:underline" href={`mailto:${p.email}`}>{p.email}</a>} />
              <Field label="Website" value={p.website && <a className="text-brand-600 hover:underline" href={p.website} target="_blank" rel="noreferrer">{p.website}</a>} />
              {!coaching && <Field label="Affiliation no." value={p.affiliationNo} />}
              <Field label={coaching ? "Brand / company" : "Management / trust"} value={p.managementName} />
              {coaching ? <Field label="Courses / exams" value={formatExams(p.exams)} /> : <Field label="Grades" value={formatStages(p.grades)} />}
              <Field label="Current partners" value={p.currentPartners} />
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Facilities</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {p.facilities ? p.facilities.split(",").filter(Boolean).map((f) => <span key={f} className="badge bg-slate-100 text-slate-700 ring-slate-200">{f}</span>) : <span className="text-sm text-slate-400">—</span>}
                </dd>
              </div>
            </dl>
          </Section>

          <Section title={`${coaching ? "Director, centre heads" : "Principal, coordinators"} & faculty (${people.length})`} actions={editable && <Link href={`/prospects/${p.id}/edit`} className="text-xs font-medium text-brand-600">Add or edit</Link>}>
            <PeopleList people={people} empty={coaching ? "No director, centre head or faculty contacts yet." : undefined} />
          </Section>

          <Section title="Lead information">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Lead source" value={p.leadSource?.name} />
              <Field label="Channel" value={p.channel?.name} />
              <Field label="Estimated potential" value={formatINR(p.estimatedPotential)} />
              <Field label="Created" value={`${formatDate(p.createdAt)} by ${p.createdBy.name}`} />
              <Field label="In current stage since" value={formatDate(p.stageChangedAt)} />
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-slate-500">Interested programmes</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {p.programmes.length ? p.programmes.map((x) => (
                    <span key={x.programmeId} className="badge bg-brand-50 text-brand-700 ring-brand-100">
                      {x.programme.name === "Other" && p.programmeOther ? `Other: ${p.programmeOther}` : x.programme.name}
                    </span>
                  )) : <span className="text-sm text-slate-400">—</span>}
                </dd>
              </div>
              {p.remarks && <div className="sm:col-span-2 lg:col-span-3"><Field label="Remarks" value={<span className="whitespace-pre-line">{p.remarks}</span>} /></div>}
            </dl>
          </Section>

          <Section title={`Follow-ups & tasks (${p.followUps.length})`}>
            {editable && <div className="mb-4"><FollowUpForm prospectId={p.id} /></div>}
            {p.followUps.length === 0 ? <p className="text-sm text-slate-500">No follow-ups yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {p.followUps.map((f) => (
                  <li key={f.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <span className={f.status === "Done" ? "text-slate-400 line-through" : "font-medium"}>{f.title}</span>
                      <div className="text-xs text-slate-500">{f.type} · due {formatDateTime(f.dueAt)} · {f.assignedTo.name} · {f.status}</div>
                    </div>
                    {editable && f.status === "Open" && (
                      <form action={setFollowUpStatus}>
                        <input type="hidden" name="id" value={f.id} />
                        <button name="status" value="Done" className="btn-ghost px-2 py-1 text-xs">Mark done</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`Visits, meetings & workshops (${p.meetings.length})`} actions={editable && <span className="flex gap-3">
            <Link href={`/visits/new?prospect=${p.id}`} className="text-xs font-medium text-brand-600">Log visit</Link>
            <Link href={`/visits/new?kind=meeting&prospect=${p.id}`} className="text-xs font-medium text-brand-600">Schedule meeting</Link>
            <Link href={`/workshops/new?prospect=${p.id}`} className="text-xs font-medium text-brand-600">Plan workshop</Link>
          </span>}>
            {p.meetings.length === 0 ? <p className="text-sm text-slate-500">No visits, meetings or workshops yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {p.meetings.map((m) => (
                  <li key={m.id} className="py-2 text-sm">
                    <Link href={activityHref(m)} className="font-medium hover:text-brand-600">{formatDate(m.scheduledAt)} {formatTime(m.checkInAt ?? m.scheduledAt)}</Link> · {activityLabel(m)} · {m.kind === "Workshop" ? m.title : m.meetingType} · {m.owner.name}
                    <div className="text-xs text-slate-600">{[m.status !== "Completed" ? m.status : m.outcome, m.attendees && `${m.status === "Scheduled" ? "with" : "met"} ${m.attendees}`, m.checkInLat != null ? "GPS ✓" : null, m._count.attachments ? `${m._count.attachments} photos` : null].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`Opportunities (${p.opportunities.length})`} actions={editable && <Link href={`/opportunities/new?prospect=${p.id}`} className="text-xs font-medium text-brand-600">New opportunity</Link>}>
            {(() => {
              const won = p.opportunities.filter((o) => o.stage === "Won");
              if (!won.length) return null;
              const students = won.reduce((a, o) => a + (o.studentsSigned ?? 0), 0);
              const value = won.reduce((a, o) => a + o.amount, 0);
              const counted = won.filter((o) => o.studentsSigned).reduce((a, o) => a + o.amount, 0);
              const avg = avgPerStudent(counted, students);
              return (
                <div className="mb-3 grid grid-cols-3 gap-2 rounded-lg bg-emerald-50 p-2 text-center text-sm">
                  <div><p className="text-xs text-slate-500">Signed value</p><p className="font-semibold tabular-nums">{formatINR(value)}</p></div>
                  <div><p className="text-xs text-slate-500">Students</p><p className="font-semibold tabular-nums">{students ? students.toLocaleString("en-IN") : "—"}</p></div>
                  <div><p className="text-xs text-slate-500">Per student</p><p className="font-semibold tabular-nums">{avg ? formatINR(avg) : "—"}</p></div>
                </div>
              );
            })()}
            {p.opportunities.length === 0 ? <p className="text-sm text-slate-500">No opportunities yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {p.opportunities.map((o) => (
                  <li key={o.id} className="flex justify-between gap-2 py-2 text-sm">
                    <div>
                      <Link href={`/opportunities/${o.id}`} className="font-medium hover:text-brand-600">{o.name}</Link>
                      <div className="text-xs text-slate-500">{o.oppId} · {o.stage} · {o.owner.name}{o.expectedCloseDate && ` · close ${formatDate(o.expectedCloseDate)}`}</div>
                      {o.stage === "Won" && <div className="text-xs text-emerald-700">{wonSummary(o.studentsSigned, o.signedValue ?? o.amount) ?? "Signed details not added yet"}</div>}
                    </div>
                    <span className="font-medium tabular-nums">{formatINR(o.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`Documents & photos (${p.attachments.length})`}>
            {editable && <div className="mb-4"><UploadForm prospectId={p.id} /></div>}
            <AttachmentGallery files={p.attachments} />
          </Section>
        </div>

        <div className="space-y-6">
          <CompletenessMeter p={{ ...p, contactsCount: p.contacts.length }} editHref={editable ? `/prospects/${p.id}/edit` : undefined} />
          <Section title="Location">
            <LocationCard p={p} />
          </Section>
          {editable && (
            <Section title="Change status">
              <StatusChangeForm prospectId={p.id} currentStageId={p.stageId} stages={stages} />
            </Section>
          )}
          {editable && can(user.role, "prospects.assign") && (
            <Section title="Assign salesperson">
              <ReassignForm prospectId={p.id} currentId={p.assignedToId} users={assignable} />
            </Section>
          )}
          <Section title="Status history">
            {p.statusHistory.length === 0 ? <Empty>No history yet.</Empty> : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-4">
                {p.statusHistory.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
                    <div className="text-sm">
                      {h.fromStage && h.fromStage.id !== h.toStage.id ? (
                        <><span className="text-slate-500">{h.fromStage.name}</span> → <span className="font-medium">{h.toStage.name}</span></>
                      ) : h.fromStage ? <span className="font-medium">Note</span> : <span className="font-medium">{h.toStage.name}</span>}
                    </div>
                    <div className="text-xs text-slate-500">{h.changedBy.name} · {formatDateTime(h.createdAt)}</div>
                    <div className="mt-1 whitespace-pre-line text-xs text-slate-700">{h.remarks}</div>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

function QuickAction({ href, icon, label, external }: { href?: string; icon: string; label: string; external?: boolean }) {
  const cls = "flex flex-col items-center justify-center gap-1 rounded-xl border bg-white py-2.5 text-xs font-medium shadow-sm";
  if (!href) return <span className={`${cls} border-slate-100 text-slate-300`} aria-disabled="true"><Icon name={icon} className="h-5 w-5" />{label}</span>;
  if (external || href.startsWith("tel:")) return <a href={href} target={external ? "_blank" : undefined} rel="noreferrer" className={`${cls} border-slate-200 text-brand-700 active:bg-brand-50`}><Icon name={icon} className="h-5 w-5" />{label}</a>;
  return <Link href={href} className={`${cls} border-slate-200 text-brand-700 active:bg-brand-50`}><Icon name={icon} className="h-5 w-5" />{label}</Link>;
}
