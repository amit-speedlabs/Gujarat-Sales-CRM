import Link from "next/link";
import { FilterToggle } from "./FilterToggle";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PRIORITIES } from "@/lib/constants";
import { BOARDS, sizeBandRange, sizeBandsFor } from "@/lib/school-profile";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_PLURALS, EXAMS, EXAM_KEYS, examWhere, typeParam } from "@/lib/account-type";
import { STATES } from "@/lib/geo";
import { NEP_STAGES, NEP_STAGE_KEYS, stageWhere } from "@/lib/nep-stages";
import { formatDate, formatINR } from "@/lib/format";
import { Empty, PriorityBadge, StageBadge, TypeBadge, TypeTabs } from "./ui";
import { SearchSelect } from "@/components/SearchSelect";

export type ListParams = Record<string, string | undefined>;

const PAGE_SIZE = 50;

export async function ProspectList({
  baseWhere, params, basePath, showOwnerFilter, owners,
}: {
  baseWhere: Prisma.ProspectWhereInput;
  params: ListParams;
  basePath: string;
  showOwnerFilter?: boolean;
  owners?: { id: string; name: string }[];
}) {
  const q = params.q?.trim();
  const type = typeParam(params.type);
  const where: Prisma.ProspectWhereInput = {
    AND: [
      baseWhere,
      { isActive: true },
      q ? { OR: [{ schoolName: { contains: q, mode: "insensitive" } }, { crmId: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }, { principalName: { contains: q, mode: "insensitive" } }, { phone: { contains: q, mode: "insensitive" } }] } : {},
      type ? { accountType: type } : {},
      params.exam && EXAM_KEYS.includes(params.exam) ? examWhere(params.exam) : {},
      params.stage ? { stageId: params.stage } : {},
      params.priority ? { priority: params.priority } : {},
      params.state ? { state: params.state } : {},
      params.city ? { city: { contains: params.city, mode: "insensitive" } } : {},
      params.owner ? { assignedToId: params.owner } : {},
      params.programme ? { programmes: { some: { programmeId: params.programme } } } : {},
      params.board ? { category: params.board === "Not set" ? null : params.board } : {},
      params.size && sizeBandRange(params.size) ? { studentCount: sizeBandRange(params.size)! } : {},
      params.district ? { district: params.district } : {},
      params.level && NEP_STAGE_KEYS.includes(params.level) ? stageWhere(params.level) : {},
    ],
  };
  const page = Math.max(1, Number(params.page) || 1);
  const [rows, total, stages, programmes] = await Promise.all([
    prisma.prospect.findMany({
      where,
      include: {
        stage: true,
        assignedTo: { select: { name: true } },
        programmes: { include: { programme: { select: { name: true, code: true } } } },
      },
      orderBy: { updatedAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.prospect.count({ where }),
    prisma.salesStage.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.programme.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
  ]);

  const qs = (extra: Record<string, string>) => {
    const sp = new URLSearchParams();
    for (const [k, val] of Object.entries({ ...params, ...extra })) if (val) sp.set(k, val);
    return `${basePath}?${sp}`;
  };

  return (
    <div className="space-y-4">
      <TypeTabs current={type} href={(t) => qs({ type: t ?? "", page: "", exam: t === "School" ? "" : params.exam ?? "", board: t === "Coaching" ? "" : params.board ?? "", level: t === "Coaching" ? "" : params.level ?? "", size: "" })} />
      <form className="card grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6" method="get">
        <input name="q" defaultValue={q} placeholder="Search school or institute, CRM ID, city, phone…" className="input col-span-2 sm:col-span-3 lg:col-span-2" />
        <FilterToggle active={["type", "exam", "stage", "priority", "programme", "state", "board", "size", "owner", "city", "district"].filter((k) => (params as Record<string, string | undefined>)[k]).length}>
        <SearchSelect name="type" defaultValue={type ?? ""} className="input">
          <option value="">Schools &amp; coaching</option>
          {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_PLURALS[t]} only</option>)}
        </SearchSelect>
        <SearchSelect name="stage" defaultValue={params.stage ?? ""} className="input">
          <option value="">All stages</option>
          {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </SearchSelect>
        <SearchSelect name="priority" defaultValue={params.priority ?? ""} className="input">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </SearchSelect>
        <SearchSelect name="programme" defaultValue={params.programme ?? ""} className="input">
          <option value="">All programmes</option>
          {programmes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SearchSelect>
        <SearchSelect name="state" defaultValue={params.state ?? ""} className="input">
          <option value="">All states</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </SearchSelect>
        {type !== "Coaching" && (
          <SearchSelect name="board" defaultValue={params.board ?? ""} className="input">
            <option value="">All boards</option>
            {BOARDS.map((b) => <option key={b}>{b}</option>)}
          </SearchSelect>
        )}
        {type !== "School" && (
          <SearchSelect name="exam" defaultValue={params.exam ?? ""} className="input">
            <option value="">Any course / exam</option>
            {EXAMS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
          </SearchSelect>
        )}
        <SearchSelect name="size" defaultValue={params.size ?? ""} className="input">
          <option value="">Any size</option>
          {sizeBandsFor(type).map((b) => <option key={b.label} value={b.label}>{b.label} students</option>)}
        </SearchSelect>
        {type !== "Coaching" && (
          <SearchSelect name="level" defaultValue={params.level ?? ""} className="input">
            <option value="">Any grades (NEP stage)</option>
            {NEP_STAGES.map((st) => <option key={st.key} value={st.key}>{st.name} ({st.range})</option>)}
          </SearchSelect>
        )}
        {params.district && <input type="hidden" name="district" value={params.district} />}
        {showOwnerFilter && owners ? (
          <SearchSelect name="owner" defaultValue={params.owner ?? ""} className="input">
            <option value="">All salespeople</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </SearchSelect>
        ) : (
          <input name="city" defaultValue={params.city} placeholder="City" className="input" />
        )}
        <div className="col-span-2 flex gap-2 sm:col-span-3 lg:col-span-6 lg:justify-end">
          <Link href={basePath} className="btn-ghost">Clear</Link>
          <button className="btn-secondary">Apply filters</button>
        </div>
        </FilterToggle>
      </form>

      <div className="text-xs text-slate-500">{total} prospect{total === 1 ? "" : "s"}</div>

      {rows.length === 0 ? (
        <div className="card"><Empty>No prospects match these filters.</Empty></div>
      ) : (
        <>
          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((p) => (
              <li key={p.id}>
                <Link href={`/prospects/${p.id}`} className="card block p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-slate-900">{p.schoolName}</div>
                    <PriorityBadge priority={p.priority} />
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">{p.crmId} · {[p.city, p.state].filter(Boolean).join(", ")}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {p.accountType === "Coaching" && <TypeBadge type={p.accountType} />}
                    <StageBadge name={p.stage.name} color={p.stage.color} />
                    <span className="text-xs text-slate-500">{p.assignedTo?.name ?? "Unassigned"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {/* Desktop table */}
          <div className="card hidden scroll-x overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">School / institute</th><th className="th">Location</th><th className="th">Stage</th>
                  <th className="th">Priority</th><th className="th">Programmes</th><th className="th">Owner</th>
                  <th className="th text-right">Potential</th><th className="th">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="td">
                      <Link href={`/prospects/${p.id}`} className="font-medium text-slate-900 hover:text-brand-600">{p.schoolName}</Link>
                      <div className="text-xs text-slate-500">{p.accountType === "Coaching" ? <span className="font-medium text-teal-700">Coaching</span> : "School"} · {p.crmId}{p.accountType === "Coaching" ? (p.exams ? ` · ${p.exams.split(",").join(", ")}` : "") : p.category ? ` · ${p.category}` : ""}{p.studentCount ? ` · ${p.studentCount.toLocaleString("en-IN")} students` : ""}</div>
                    </td>
                    <td className="td">{[p.city, p.district !== p.city ? p.district : null].filter(Boolean).join(", ")}<div className="text-xs text-slate-500">{p.state}</div></td>
                    <td className="td"><StageBadge name={p.stage.name} color={p.stage.color} /></td>
                    <td className="td"><PriorityBadge priority={p.priority} /></td>
                    <td className="td max-w-[14rem] text-xs">{p.programmes.map((x) => x.programme.code ?? x.programme.name).join(", ")}</td>
                    <td className="td">{p.assignedTo?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                    <td className="td text-right">{formatINR(p.estimatedPotential)}</td>
                    <td className="td text-xs text-slate-500">{formatDate(p.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > PAGE_SIZE && (
            <div className="flex justify-between text-sm">
              {page > 1 ? <Link className="btn-secondary" href={qs({ page: String(page - 1) })}>Previous</Link> : <span />}
              <span className="self-center text-slate-500">Page {page} of {Math.ceil(total / PAGE_SIZE)}</span>
              {page * PAGE_SIZE < total ? <Link className="btn-secondary" href={qs({ page: String(page + 1) })}>Next</Link> : <span />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
