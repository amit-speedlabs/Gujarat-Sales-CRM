import { prisma } from "./db";
import type { Prisma } from "@prisma/client";

type Db = Prisma.TransactionClient | typeof prisma;

export async function audit(
  db: Db,
  userId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  details?: unknown,
) {
  await db.auditLog.create({
    data: { userId, action, entity, entityId, details: details === undefined ? null : JSON.stringify(details) },
  });
}
