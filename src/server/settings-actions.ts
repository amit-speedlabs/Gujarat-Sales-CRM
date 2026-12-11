"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { str } from "@/lib/format";

const KINDS = ["leadSource", "channel", "programme", "salesStage"] as const;
type Kind = (typeof KINDS)[number];

// Each master-data table shares name / order / isActive columns.
function table(kind: Kind) {
  return prisma[kind] as unknown as {
    create(args: { data: Record<string, unknown> }): Promise<{ id: string }>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
    aggregate(args: { _max: { order: true } }): Promise<{ _max: { order: number | null } }>;
  };
}

export async function addMasterItem(formData: FormData) {
  const user = await requirePermission("settings.manage");
  const kind = String(formData.get("kind")) as Kind;
  const name = str(formData.get("name"));
  if (!KINDS.includes(kind) || !name) return;
  const max = await table(kind).aggregate({ _max: { order: true } });
  try {
    const created = await table(kind).create({ data: { name, order: (max._max.order ?? 0) + 1 } });
    await audit(prisma, user.id, "create", kind, created.id, { name });
  } catch {
    // duplicate name: ignore
  }
  revalidatePath("/settings");
}

export async function updateMasterItem(formData: FormData) {
  const user = await requirePermission("settings.manage");
  const kind = String(formData.get("kind")) as Kind;
  const id = String(formData.get("id"));
  if (!KINDS.includes(kind)) return;
  const data: Record<string, unknown> = {};
  const name = str(formData.get("name"));
  if (name) data.name = name;
  const order = str(formData.get("order"));
  if (order !== null && Number.isFinite(Number(order))) data.order = Number(order);
  if (formData.has("toggle")) data.isActive = formData.get("toggle") === "on";
  if (kind === "salesStage" && str(formData.get("color"))) data.color = str(formData.get("color"));
  try {
    await table(kind).update({ where: { id }, data });
    await audit(prisma, user.id, "update", kind, id, data);
  } catch {
    // duplicate name: ignore
  }
  revalidatePath("/settings");
}

export async function saveApprovalThreshold(formData: FormData) {
  const user = await requirePermission("settings.manage");
  const n = Number(String(formData.get("threshold") ?? "").replace(/[,₹\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) return;
  await prisma.setting.upsert({ where: { key: "opportunity.approvalThreshold" }, create: { key: "opportunity.approvalThreshold", value: String(n) }, update: { value: String(n) } });
  await audit(prisma, user.id, "update", "Setting", "opportunity.approvalThreshold", { value: n });
  revalidatePath("/settings");
}
