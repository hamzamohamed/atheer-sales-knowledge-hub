import "server-only";
import { db, num } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getBusinessSettings } from "@/lib/server-utils";
import { manufacturingGate } from "@/lib/finance/rules";

type Tx = Prisma.TransactionClient | typeof db;

/** Manufacturing gate inputs for a project (deposit paid incl. measurement credit). Server-only. */
export async function projectGateData(tx: Tx, projectId: string) {
  const p = await tx.project.findUniqueOrThrow({ where: { id: projectId }, include: { invoices: { include: { allocations: true } } } });
  const bs = await getBusinessSettings(tx);
  const paid = p.invoices.filter((i) => i.status !== "VOID").reduce((a, i) => a + i.allocations.reduce((s, x) => s + num(x.amount), 0) + num(i.credit), 0);
  return { project: p, gate: manufacturingGate({ designApproved: p.designApproved, contractTotal: num(p.contractValue), depositPct: bs.depositPct, paidTowardsProject: paid }) };
}
