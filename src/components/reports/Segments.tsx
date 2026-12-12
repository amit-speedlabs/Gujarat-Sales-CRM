import { prisma } from "@/lib/db";
import { Section } from "@/components/ui";
import { BarList } from "@/components/Charts";
import { segment, pct, type SegmentRow } from "@/lib/analytics";
import { BOARDS, FACILITIES, FEE_BANDS, MEDIUMS, SIZE_BANDS, feeBand, gradeCoverage, sizeBand } from "@/lib/school-profile";
import { COVERAGE_ORDER, NEP_STAGES, parseStages } from "@/lib/nep-stages";
import { SCHOOL_TYPES } from "@/lib/constants";
import { compactINR, scopes, type ReportContext } from "./context";

function SegmentTable({ rows, first, link }: { rows: SegmentRow[]; first: string; link?: (label: string) => string | null }) {
  return (
    <div className="scroll-x overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr><th className="th">{first}</th><th className="th text-right">Schools</th><th className="th text-right">Students</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th><th className="th text-right">Potential</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && <tr><td className="td text-slate-400" colSpan={6}>No data</td></tr>}
          {rows.map((r) => {
            const href = link?.(r.label);
            return (
              <tr key={r.label} className={r.label === "Not set" ? "text-slate-500" : ""}>
                <td className="td whitespace-nowrap">{href ? <a href={href} className="hover:text-brand-600 hover:underline">{r.label}</a> : r.label}</td>
                <td className="td text-right tabular-nums">{r.schools}</td>
                <td className="td text-right tabular-nums">{r.students ? r.students.toLocaleString("en-IN") : "—"}</td>
                <td className="td text-right tabular-nums">{r.won}</td>
                <td className="td text-right tabular-nums">{r.schools ? `${pct(r.won, r.schools)}%` : "—"}</td>
                <td className="td text-right tabular-nums">{r.potential ? compactINR(r.potential) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export async function SegmentsTab({ ctx }: { ctx: ReportContext }) {
  const s = scopes(ctx);
  const schools = await prisma.prospect.findMany({
    where: s.prospects,
    select: {
      category: true, schoolType: true, studentCount: true, feeMin: true, feeMax: true, mediumOfInstruction: true, grades: true,
      district: true, city: true, facilities: true, estimatedPotential: true, stage: { select: { isWon: true } },
    },
  });
  const seg = (key: (p: (typeof schools)[number]) => string, order?: string[]) =>
    segment(schools, key, (p) => p.stage.isWon, (p) => p.studentCount ?? 0, (p) => p.estimatedPotential ?? 0, order);

  const boards = seg((p) => p.category ?? "Not set", BOARDS);
  const sizes = seg((p) => sizeBand(p.studentCount), SIZE_BANDS.map((b) => b.label));
  const fees = seg((p) => feeBand(p.feeMin, p.feeMax), FEE_BANDS.map((b) => b.label));
  const types = seg((p) => p.schoolType ?? "Not set", SCHOOL_TYPES);
  const mediums = seg((p) => p.mediumOfInstruction ?? "Not set", MEDIUMS);
  const coverage = seg((p) => gradeCoverage(p.grades), COVERAGE_ORDER);
  const stageRows = NEP_STAGES.map((st) => {
    const offering = schools.filter((p) => parseStages(p.grades).includes(st.key));
    return { key: st.key, label: `${st.key} (${st.range.replace("Grades ", "")})`, value: offering.length, won: offering.filter((p) => p.stage.isWon).length };
  });
  const districts = seg((p) => p.district ?? "Not set");
  const totalStudents = schools.reduce((a, p) => a + (p.studentCount ?? 0), 0);
  const wonStudents = schools.filter((p) => p.stage.isWon).reduce((a, p) => a + (p.studentCount ?? 0), 0);
  const facilityRows = FACILITIES.map((f) => ({ label: f, value: schools.filter((p) => p.facilities.split(",").includes(f)).length }))
    .filter((r) => r.value > 0).sort((a, b) => b.value - a.value);

  const link = (param: string) => (label: string) => (label === "Not set" && param !== "board" ? null : `/schools?${new URLSearchParams({ [param]: label })}`);

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        {schools.length} schools in your scope with {totalStudents.toLocaleString("en-IN")} students on record. Won schools cover {wonStudents.toLocaleString("en-IN")} students
        ({pct(wonStudents, totalStudents) ?? 0}% of the reachable students). Conversion = won ÷ schools. Snapshot as of today.
      </p>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Schools by board">
          <BarList rows={boards.map((r) => ({ label: r.label, value: r.schools, hint: `${r.won} won`, href: link("board")(r.label) ?? undefined }))} />
        </Section>
        <Section title="Students by school size">
          <BarList rows={sizes.map((r) => ({ label: r.label, value: r.schools, hint: `${r.students.toLocaleString("en-IN")} students`, href: link("size")(r.label) ?? undefined }))} />
        </Section>
      </div>
      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Section title="Board"><SegmentTable first="Board" rows={boards} link={link("board")} /></Section>
        <Section title="School size (students)"><SegmentTable first="Size" rows={sizes} link={link("size")} /></Section>
        <Section title="Annual fee band"><SegmentTable first="Fee per student" rows={fees} /></Section>
        <Section title="School type"><SegmentTable first="Type" rows={types} /></Section>
        <Section title="Medium of instruction"><SegmentTable first="Medium" rows={mediums} /></Section>
        <Section title="Highest NEP stage offered"><SegmentTable first="Grades" rows={coverage} /></Section>
        <Section title="Schools offering each NEP stage">
          <BarList rows={stageRows.map((r) => ({ label: r.label, value: r.value, hint: `${r.won} won`, href: `/schools?${new URLSearchParams({ level: r.key })}` }))} />
        </Section>
        <Section title="District"><SegmentTable first="District" rows={districts.slice(0, 20)} link={link("district")} /></Section>
        <Section title="Facilities recorded">
          <BarList empty="No facilities recorded yet" rows={facilityRows.map((r) => ({ ...r, hint: `${pct(r.value, schools.length)}%` }))} />
        </Section>
      </div>
    </div>
  );
}
