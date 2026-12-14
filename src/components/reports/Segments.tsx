import { prisma } from "@/lib/db";
import { Section } from "@/components/ui";
import { BarList } from "@/components/Charts";
import { segment, pct, type SegmentRow } from "@/lib/analytics";
import { ALL_FACILITIES, BOARDS, FEE_BANDS, MEDIUMS, SIZE_BANDS, feeBand, gradeCoverage, sizeBand } from "@/lib/school-profile";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_PLURALS, COACHING, COACHING_SIZE_BANDS, COACHING_TYPES, DELIVERY_MODES, EXAMS, SCHOOL, isCoaching, parseExams } from "@/lib/account-type";
import { COVERAGE_ORDER, NEP_STAGES, parseStages } from "@/lib/nep-stages";
import { SCHOOL_TYPES } from "@/lib/constants";
import { compactINR, scopes, type ReportContext } from "./context";

function SegmentTable({ rows, first, link }: { rows: SegmentRow[]; first: string; link?: (label: string) => string | null }) {
  return (
    <div className="scroll-x overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr><th className="th">{first}</th><th className="th text-right">Count</th><th className="th text-right">Students</th><th className="th text-right">Won</th><th className="th text-right">Conversion</th><th className="th text-right">Potential</th></tr>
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
  const all = await prisma.prospect.findMany({
    where: s.prospects,
    select: {
      accountType: true, category: true, schoolType: true, studentCount: true, feeMin: true, feeMax: true, mediumOfInstruction: true, grades: true,
      exams: true, deliveryMode: true,
      district: true, city: true, facilities: true, estimatedPotential: true, stage: { select: { isWon: true } },
    },
  });
  type P = (typeof all)[number];
  const segOf = (rows: P[]) => (key: (p: P) => string, order?: string[]) =>
    segment(rows, key, (p) => p.stage.isWon, (p) => p.studentCount ?? 0, (p) => p.estimatedPotential ?? 0, order);
  const schools = all.filter((p) => !isCoaching(p.accountType));
  const coaching = all.filter((p) => isCoaching(p.accountType));
  const showSchools = ctx.accountType !== COACHING && schools.length > 0;
  const showCoaching = ctx.accountType !== SCHOOL && coaching.length > 0;

  const seg = segOf(schools);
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

  const cseg = segOf(coaching);
  const cSizes = cseg((p) => sizeBand(p.studentCount, COACHING), COACHING_SIZE_BANDS.map((b) => b.label));
  const cFees = cseg((p) => feeBand(p.feeMin, p.feeMax), FEE_BANDS.map((b) => b.label));
  const cTypes = cseg((p) => p.schoolType ?? "Not set", COACHING_TYPES);
  const cModes = cseg((p) => p.deliveryMode ?? "Not set", DELIVERY_MODES);
  const examRows = EXAMS.map((e) => {
    const offering = coaching.filter((p) => parseExams(p.exams).includes(e.key));
    return { key: e.key, label: e.label, value: offering.length, won: offering.filter((p) => p.stage.isWon).length };
  }).filter((r) => r.value > 0);

  const byType = segOf(all)((p) => ACCOUNT_TYPE_PLURALS[p.accountType] ?? p.accountType, ACCOUNT_TYPES.map((t) => ACCOUNT_TYPE_PLURALS[t]));
  const districts = segOf(all)((p) => p.district ?? "Not set");
  const totalStudents = all.reduce((a, p) => a + (p.studentCount ?? 0), 0);
  const wonStudents = all.filter((p) => p.stage.isWon).reduce((a, p) => a + (p.studentCount ?? 0), 0);
  const facilityRows = ALL_FACILITIES.map((f) => ({ label: f, value: all.filter((p) => p.facilities.split(",").includes(f)).length }))
    .filter((r) => r.value > 0).sort((a, b) => b.value - a.value);

  const link = (param: string, type?: string) => (label: string) =>
    label === "Not set" && param !== "board" ? null : `/schools?${new URLSearchParams({ ...(type ? { type } : {}), [param]: label })}`;
  const noun = ctx.accountType ? ACCOUNT_TYPE_PLURALS[ctx.accountType].toLowerCase() : "schools and coaching institutes";

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        {all.length} {noun} in your scope with {totalStudents.toLocaleString("en-IN")} students on record. Won accounts cover {wonStudents.toLocaleString("en-IN")} students
        ({pct(wonStudents, totalStudents) ?? 0}% of the reachable students). Conversion = won ÷ count. Snapshot as of today.
      </p>
      {!ctx.accountType && (
        <Section title="Schools vs coaching institutes"><SegmentTable first="Type" rows={byType} link={(l) => `/schools?type=${l === ACCOUNT_TYPE_PLURALS[COACHING] ? COACHING : SCHOOL}`} /></Section>
      )}

      {showSchools && (
        <>
          {!ctx.accountType && <h2 className="pt-2 text-base font-semibold text-slate-800">Schools</h2>}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Section title="Schools by board">
              <BarList rows={boards.map((r) => ({ label: r.label, value: r.schools, hint: `${r.won} won`, href: link("board", SCHOOL)(r.label) ?? undefined }))} />
            </Section>
            <Section title="Students by school size">
              <BarList rows={sizes.map((r) => ({ label: r.label, value: r.schools, hint: `${r.students.toLocaleString("en-IN")} students`, href: link("size", SCHOOL)(r.label) ?? undefined }))} />
            </Section>
          </div>
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
            <Section title="Board"><SegmentTable first="Board" rows={boards} link={link("board", SCHOOL)} /></Section>
            <Section title="School size (students)"><SegmentTable first="Size" rows={sizes} link={link("size", SCHOOL)} /></Section>
            <Section title="Annual fee band"><SegmentTable first="Fee per student" rows={fees} /></Section>
            <Section title="School type"><SegmentTable first="Type" rows={types} /></Section>
            <Section title="Medium of instruction"><SegmentTable first="Medium" rows={mediums} /></Section>
            <Section title="Highest NEP stage offered"><SegmentTable first="Grades" rows={coverage} /></Section>
            <Section title="Schools offering each NEP stage">
              <BarList rows={stageRows.map((r) => ({ label: r.label, value: r.value, hint: `${r.won} won`, href: `/schools?${new URLSearchParams({ type: SCHOOL, level: r.key })}` }))} />
            </Section>
          </div>
        </>
      )}

      {showCoaching && (
        <>
          {!ctx.accountType && <h2 className="pt-2 text-base font-semibold text-slate-800">Coaching institutes</h2>}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Section title="Institutes by course / exam">
              <BarList empty="No courses recorded yet" rows={examRows.map((r) => ({ label: r.label, value: r.value, hint: `${r.won} won`, href: `/schools?${new URLSearchParams({ type: COACHING, exam: r.key })}` }))} />
            </Section>
            <Section title="Students by institute size">
              <BarList rows={cSizes.map((r) => ({ label: r.label, value: r.schools, hint: `${r.students.toLocaleString("en-IN")} students`, href: link("size", COACHING)(r.label) ?? undefined }))} />
            </Section>
          </div>
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
            <Section title="Institute size (students enrolled)"><SegmentTable first="Size" rows={cSizes} link={link("size", COACHING)} /></Section>
            <Section title="Course fee band"><SegmentTable first="Fee per student" rows={cFees} /></Section>
            <Section title="Institute type"><SegmentTable first="Type" rows={cTypes} /></Section>
            <Section title="Teaching mode"><SegmentTable first="Mode" rows={cModes} /></Section>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Section title="District"><SegmentTable first="District" rows={districts.slice(0, 20)} link={link("district", ctx.accountType)} /></Section>
        <Section title="Facilities recorded">
          <BarList empty="No facilities recorded yet" rows={facilityRows.map((r) => ({ ...r, hint: `${pct(r.value, all.length)}%` }))} />
        </Section>
      </div>
    </div>
  );
}
