import type { Prisma } from "@prisma/client";

async function next(tx: Prisma.TransactionClient, key: string): Promise<number> {
  const counter = await tx.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return counter.value;
}

/** Next sequential School Code, e.g. GSC-000042. Must run inside a transaction. */
export async function nextCrmId(tx: Prisma.TransactionClient): Promise<string> {
  return `GSC-${String(await next(tx, "prospect")).padStart(6, "0")}`;
}

/** Next opportunity number, e.g. OPP-000007. */
export async function nextOppId(tx: Prisma.TransactionClient): Promise<string> {
  return `OPP-${String(await next(tx, "opportunity")).padStart(6, "0")}`;
}
