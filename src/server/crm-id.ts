import type { Prisma } from "@prisma/client";

/** Next sequential School Code, e.g. GSC-000042. Must run inside a transaction. */
export async function nextCrmId(tx: Prisma.TransactionClient): Promise<string> {
  const counter = await tx.counter.upsert({
    where: { key: "prospect" },
    create: { key: "prospect", value: 1 },
    update: { value: { increment: 1 } },
  });
  return `GSC-${String(counter.value).padStart(6, "0")}`;
}
