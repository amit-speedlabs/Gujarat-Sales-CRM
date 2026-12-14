"use server";

import { normaliseBoard, parseMapsCoordinates } from "@/lib/school-profile";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { parseCsv } from "@/lib/csv";
import { mapHeaders, type ImportField } from "@/lib/import-map";
import { findDuplicates, normaliseName, phoneKey, type DuplicateCandidate } from "@/lib/duplicates";
import { PRIORITIES, SCHOOL_TYPES } from "@/lib/constants";
import { toStages } from "@/lib/nep-stages";
import { COACHING, COACHING_TYPES, DELIVERY_MODES, SCHOOL, normaliseAccountType, toExams } from "@/lib/account-type";
import { nextCrmId } from "./crm-id";
import { EMAIL_FIELDS, PHONE_FIELDS, checkEmail, checkPhone } from "@/lib/contact-validation";

export type ImportRow = { row: number; school: string; status: "create" | "duplicate" | "error" | "created" | "skipped"; detail: string };
export type ImportResult = { error?: string; rows?: ImportRow[]; summary?: string; committed?: boolean; unknownColumns?: string[] };

const MAX_ROWS = 2000;
const MAX_BYTES = 5 * 1024 * 1024;

const intOrNull = (v: string | null) => { const n = toNum(v); return n == null ? null : Math.round(n); };
const pick = (list: string[], v: string | null) => (v ? list.find((x) => x.toLowerCase() === v.toLowerCase()) ?? null : null);
const toNum = (v: string | null) => {
  if (!v) return null;
  const n = Number(v.replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export async function importProspects(_prev: ImportResult | undefined, fd: FormData): Promise<ImportResult> {
  const user = await requirePermission("data.import");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (file.size > MAX_BYTES) return { error: "The file is larger than 5 MB. Split it into smaller files." };
  const commit = fd.get("mode") === "import";
  const skipDuplicates = fd.get("duplicates") !== "import";

  const rows = parseCsv(await file.text());
  if (rows.length < 2) return { error: "The file has no data rows." };
  const { map, unknown } = mapHeaders(rows[0]);
  if (map.schoolName === undefined) return { error: "Could not find a “School Name” column. Download the template for the expected headers." };
  const data = rows.slice(1);
  if (data.length > MAX_ROWS) return { error: `At most ${MAX_ROWS} rows per import (this file has ${data.length}).` };

  const [sources, channels, programmes, users, stage, existing] = await Promise.all([
    prisma.leadSource.findMany({ where: { isActive: true } }),
    prisma.channel.findMany({ where: { isActive: true } }),
    prisma.programme.findMany({ where: { isActive: true } }),
    prisma.user.findMany({ where: { isActive: true }, select: { id: true, email: true, managerId: true } }),
    prisma.salesStage.findFirst({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.prospect.findMany({
      where: { isActive: true },
      select: { id: true, crmId: true, schoolName: true, city: true, pinCode: true, phone: true, email: true, affiliationNo: true },
    }),
  ]);
  if (!stage) return { error: "No sales stages configured." };
  const crmById = new Map(existing.map((e) => [e.id, e.crmId]));
  const candidates: DuplicateCandidate[] = [...existing];

  const report: ImportRow[] = [];
  const toCreate: { data: Record<string, unknown>; programmeIds: string[]; row: number; school: string }[] = [];

  data.forEach((cells, i) => {
    const rowNo = i + 2;
    const get = (f: ImportField) => {
      const idx = map[f];
      const v = idx === undefined ? "" : (cells[idx] ?? "").trim();
      return v === "" ? null : v;
    };
    const schoolName = get("schoolName");
    if (!schoolName) return report.push({ row: rowNo, school: "", status: "error", detail: "School / institute name is missing" });

    const problems: string[] = [];
    // Account type: given, or Coaching when the row lists exams, otherwise School (old files).
    const rawType = get("accountType");
    const examList = toExams(get("exams"));
    const accountType = normaliseAccountType(rawType) ?? (rawType ? null : examList.exams.length ? COACHING : SCHOOL);
    if (!accountType) problems.push(`unknown account type “${rawType}” (use School or Coaching)`);
    const coaching = accountType === COACHING;
    if (coaching && examList.unknown.length) problems.push(`unknown course or exam “${examList.unknown.join(", ")}” (use JEE, NEET, GUJCET, Foundation, Boards, Olympiad, CUET, Commerce, Govt Exams, Other)`);
    const rawMode = get("deliveryMode");
    const deliveryMode = rawMode ? DELIVERY_MODES.find((m) => m.toLowerCase().startsWith(rawMode.toLowerCase().slice(0, 5))) ?? null : null;
    if (coaching && rawMode && !deliveryMode) problems.push(`unknown teaching mode “${rawMode}” (use Offline, Online or Hybrid)`);
    // Same rules as the school form: Indian mobile or landline with STD code, well-formed email; saved in standard format.
    const clean: Record<string, string | null> = {};
    for (const [f, label] of Object.entries({ ...PHONE_FIELDS, ...EMAIL_FIELDS })) {
      const raw = get(f as ImportField);
      const r = f in PHONE_FIELDS ? checkPhone(raw) : checkEmail(raw);
      if (r.ok) clean[f] = r.value;
      else problems.push(`${label} “${raw}”: ${r.error.charAt(0).toLowerCase()}${r.error.slice(1)}`);
    }
    const email = clean.email;
    const sourceName = get("leadSource");
    const source = sourceName ? sources.find((s) => s.name.toLowerCase() === sourceName.toLowerCase()) : null;
    if (sourceName && !source) problems.push(`unknown lead source “${sourceName}”`);
    const channelName = get("channel");
    const channel = channelName ? channels.find((s) => s.name.toLowerCase() === channelName.toLowerCase()) : null;
    if (channelName && !channel) problems.push(`unknown channel “${channelName}”`);
    const ownerEmail = get("assignedToEmail");
    const owner = ownerEmail ? users.find((u) => u.email.toLowerCase() === ownerEmail.toLowerCase()) : null;
    if (ownerEmail && !owner) problems.push(`no active user ${ownerEmail}`);
    const progNames = (get("programmes") ?? "").split(/[;|]/).map((s) => s.replace(/:.*$/, "").trim()).filter(Boolean);
    const programmeIds: string[] = [];
    for (const n of progNames) {
      const p = programmes.find((x) => x.name.toLowerCase() === n.toLowerCase() || x.code?.toLowerCase() === n.toLowerCase());
      if (p) programmeIds.push(p.id); else problems.push(`unknown programme “${n}”`);
    }
    const levels = coaching ? { stages: [], unknown: [] } : toStages(get("grades"));
    if (levels.unknown.length) problems.push(`unknown grade or NEP stage “${levels.unknown.join(", ")}” (use Pre-Primary, Foundation, Preparatory, Middle, Secondary, Senior Secondary, or grade numbers like 1-12)`);
    if (problems.length) return report.push({ row: rowNo, school: schoolName, status: "error", detail: problems.join("; ") });

    const record = {
      schoolName, city: get("city"), pinCode: get("pinCode"), phone: clean.phone, email, affiliationNo: coaching ? null : get("affiliationNo"),
    };
    const dup = findDuplicates(record, candidates).find((m) => m.level === "strong");
    if (dup) {
      const where = crmById.get(dup.id) ?? `row ${dup.id.replace("row:", "")} of this file`;
      report.push({ row: rowNo, school: schoolName, status: skipDuplicates ? "duplicate" : "create", detail: `${skipDuplicates ? "Matches" : "Imported despite match with"} ${where} (${dup.reasons.join(", ")})` });
      if (skipDuplicates) return;
    } else {
      report.push({ row: rowNo, school: schoolName, status: "create", detail: owner ? `Assigned to ${owner.email}` : "Assigned to you" });
    }
    candidates.push({ id: `row:${rowNo}`, ...record });

    const grades = levels.stages;
    const assignedToId = owner?.id ?? user.id;
    toCreate.push({
      row: rowNo, school: schoolName, programmeIds,
      data: {
        ...record, nameKey: normaliseName(schoolName), phoneKey: phoneKey(record.phone),
        accountType: accountType ?? SCHOOL, exams: coaching ? examList.exams.join(",") : "", deliveryMode: coaching ? deliveryMode : null,
        category: coaching ? null : normaliseBoard(get("category"), get("state")), schoolType: pick(coaching ? COACHING_TYPES : SCHOOL_TYPES, get("schoolType")),
        website: get("website"), address: get("address"), state: get("state"), district: get("district"), area: get("area"),
        latitude: toNum(get("latitude")) ?? parseMapsCoordinates(get("mapsUrl"))?.lat ?? null,
        longitude: toNum(get("longitude")) ?? parseMapsCoordinates(get("mapsUrl"))?.lng ?? null,
        studentCount: intOrNull(get("studentCount")), branchCount: toNum(get("branchCount")), grades: grades.join(","),
        managementName: get("managementName"), principalName: get("principalName"), principalPhone: clean.principalPhone,
        principalEmail: clean.principalEmail, coordinatorName: get("coordinatorName"), coordinatorPhone: clean.coordinatorPhone,
        coordinatorEmail: clean.coordinatorEmail, mediumOfInstruction: get("mediumOfInstruction"),
        establishedYear: intOrNull(get("establishedYear")), teacherCount: intOrNull(get("teacherCount")),
        feeMin: intOrNull(get("feeMin")), feeMax: intOrNull(get("feeMax")), mapsUrl: get("mapsUrl"),
        leadSourceId: source?.id ?? null, channelId: channel?.id ?? null,
        assignedToId, reportingManagerId: users.find((u) => u.id === assignedToId)?.managerId ?? null,
        priority: pick([...PRIORITIES], get("priority")) ?? "Warm", estimatedPotential: toNum(get("estimatedPotential")),
        remarks: get("remarks"), createdById: user.id, stageId: stage.id,
      },
    });
  });

  const counts = { create: toCreate.length, dup: report.filter((r) => r.status === "duplicate").length, err: report.filter((r) => r.status === "error").length };
  if (!commit) {
    return {
      rows: report, unknownColumns: unknown,
      summary: `Preview: ${counts.create} will be created, ${counts.dup} duplicates skipped, ${counts.err} rows with errors. Nothing has been saved yet.`,
    };
  }

  let created = 0;
  for (const c of toCreate) {
    await prisma.$transaction(async (tx) => {
      const crmId = await nextCrmId(tx);
      const p = await tx.prospect.create({
        data: { ...(c.data as Parameters<typeof tx.prospect.create>[0]["data"]), crmId, programmes: { create: c.programmeIds.map((programmeId) => ({ programmeId })) } },
      });
      await tx.statusHistory.create({ data: { prospectId: p.id, toStageId: stage.id, changedById: user.id, remarks: `Imported from ${file.name} (row ${c.row})` } });
    });
    const r = report.find((x) => x.row === c.row);
    if (r) r.status = "created";
    created++;
  }
  for (const r of report) if (r.status === "duplicate") r.status = "skipped";
  await audit(prisma, user.id, "import", "Prospect", null, { file: file.name, created, duplicates: counts.dup, errors: counts.err });
  revalidatePath("/schools");
  return { rows: report, committed: true, unknownColumns: unknown, summary: `Imported ${created} schools / institutes. ${counts.dup} duplicates skipped, ${counts.err} rows had errors.` };
}
