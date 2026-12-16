import "server-only";
import { db, num } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { calculateItem, calculateQuotationTotals, type EngineMaterial, type ItemBreakdown } from "@/lib/pricing/engine";
import { parseTemplateRules } from "@/lib/pricing/template-schema";
import { getPricingSettings, BusinessRuleError } from "@/lib/server-utils";

type Tx = Prisma.TransactionClient | typeof db;

export async function loadMaterialsMap(tx: Tx = db): Promise<Record<string, EngineMaterial>> {
  const rows = await tx.material.findMany({ where: { active: true } });
  return Object.fromEntries(
    rows.map((m) => [
      m.code,
      {
        code: m.code, name: m.name, nameAr: m.nameAr, category: m.category, unit: m.unit,
        price: num(m.price), sheetLength: m.sheetLength, sheetWidth: m.sheetWidth, thickness: m.thickness ? num(m.thickness) : null,
      } satisfies EngineMaterial,
    ]),
  );
}

export type CalcInput = {
  templateId: string;
  width: number; height: number; depth: number; quantity: number;
  params?: Record<string, number>;
  slotMaterials?: Record<string, string>;
};

/** Always recomputes from current DB prices & settings — client numbers are never trusted. */
export async function computeItem(input: CalcInput, tx: Tx = db) {
  const tpl = await tx.productTemplate.findUnique({ where: { id: input.templateId } });
  if (!tpl || !tpl.active) throw new BusinessRuleError("Template not found");
  const parsed = parseTemplateRules(tpl.rules);
  if (!parsed.ok) throw new BusinessRuleError(`Template rules are invalid: ${parsed.errors.join("; ")}`);
  const [materials, settings] = await Promise.all([loadMaterialsMap(tx), getPricingSettings(tx)]);
  const breakdown = calculateItem({ ...input, rules: parsed.rules, materials, settings });
  return { template: tpl, breakdown };
}

/** Removes internal cost & margin data for users without `pricing.viewCost`. */
export function sanitizeBreakdown(b: ItemBreakdown, canViewCost: boolean) {
  if (canViewCost) return b;
  return {
    estimate: b.estimate,
    inputs: b.inputs,
    variables: b.variables,
    panels: b.panels,
    boards: b.boards.map(({ unitPrice: _u, cost: _c, ...rest }) => rest),
    edges: b.edges.map(({ unitPrice: _u, cost: _c, ...rest }) => rest),
    hardware: b.hardware.map(({ unitPrice: _u, cost: _c, ...rest }) => rest),
    costs: null,
    pricing: { unitPrice: b.pricing.unitPrice, lineTotal: b.pricing.lineTotal },
    warnings: b.warnings,
  };
}
export type SafeBreakdown = ReturnType<typeof sanitizeBreakdown>;

/** Recomputes and persists quotation totals from its (snapshotted) items. */
export async function recalcQuotation(tx: Tx, quotationId: string) {
  const q = await tx.quotation.findUniqueOrThrow({ where: { id: quotationId }, include: { items: true } });
  const totals = calculateQuotationTotals({
    lines: q.items.map((i) => ({ lineTotal: num(i.lineTotal), cost: num(i.unitCost) * i.quantity })),
    discountPct: num(q.discountPct),
    vatPct: num(q.vatPct),
  });
  await tx.quotation.update({
    where: { id: quotationId },
    data: {
      subtotal: totals.subtotal, discountAmount: totals.discountAmount, vatAmount: totals.vatAmount,
      total: totals.total, totalCost: totals.totalCost,
    },
  });
  return totals;
}

export function assertEditable(status: string) {
  if (!["DRAFT", "PRELIMINARY"].includes(status))
    throw new BusinessRuleError("Only draft/preliminary quotations can be changed. Approved quotations are locked.");
}

/** Record-level access: staff without `customers.readAll` may only touch their own customers' quotations. */
export async function assertQuotationAccess(tx: Tx, user: import("@/lib/auth/session").CurrentUser, quotationId: string) {
  const { customerScope } = await import("@/lib/auth/guard");
  const q = await tx.quotation.findFirst({ where: { id: quotationId, customer: customerScope(user) }, select: { id: true } });
  if (!q) throw new BusinessRuleError("Quotation not found");
}
