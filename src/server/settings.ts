import "server-only";
import { prisma } from "@/lib/db";
import { DEFAULT_APPROVAL_THRESHOLD } from "@/lib/opportunity";

export async function getApprovalThreshold(): Promise<number> {
  const s = await prisma.setting.findUnique({ where: { key: "opportunity.approvalThreshold" } });
  const n = s ? Number(s.value) : NaN;
  return Number.isFinite(n) ? n : DEFAULT_APPROVAL_THRESHOLD;
}
