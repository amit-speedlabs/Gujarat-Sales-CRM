import type { Prisma } from "@prisma/client";

/**
 * Move a prospect forward to `targetName` as a side effect of an activity (visit, meeting,
 * opportunity). Never moves backwards and never reopens a closed stage, so manual status
 * decisions are respected. Records a normal status-history entry.
 */
export async function advanceStage(
  tx: Prisma.TransactionClient,
  prospectId: string,
  targetName: string,
  userId: string,
  remarks: string,
): Promise<boolean> {
  const [prospect, target] = await Promise.all([
    tx.prospect.findUnique({ where: { id: prospectId }, include: { stage: true } }),
    tx.salesStage.findFirst({ where: { name: targetName, isActive: true } }),
  ]);
  if (!prospect || !target) return false;
  const cur = prospect.stage;
  const parked = cur.isClosed || cur.name === "On Hold";
  if (parked || cur.order >= target.order) return false;
  await tx.prospect.update({ where: { id: prospectId }, data: { stageId: target.id, stageChangedAt: new Date() } });
  await tx.statusHistory.create({
    data: { prospectId, fromStageId: cur.id, toStageId: target.id, changedById: userId, remarks },
  });
  return true;
}
