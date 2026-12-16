import { describe, expect, it } from "vitest";
import { calculateItem, calculateQuotationTotals, discountNeedsApproval, PricingError } from "@/lib/pricing/engine";
import { DEFAULT_MATERIALS, DEFAULT_PRICING_SETTINGS, DEFAULT_TEMPLATES } from "@/lib/pricing/default-data";
import { parseTemplateRules } from "@/lib/pricing/template-schema";

const materials = Object.fromEntries(DEFAULT_MATERIALS.map((m) => [m.code, m]));
const tpl = (code: string) => DEFAULT_TEMPLATES.find((t) => t.code === code)!.rules;
const base = (over: Partial<Parameters<typeof calculateItem>[0]> = {}) =>
  calculateItem({ rules: tpl("KIT-BASE"), width: 600, height: 720, depth: 560, quantity: 1, materials, settings: DEFAULT_PRICING_SETTINGS, ...over });

describe("default templates", () => {
  it.each(DEFAULT_TEMPLATES.map((t) => [t.code, t]))("%s passes static validation", (_c, t) => {
    expect(parseTemplateRules(t.rules)).toEqual({ ok: true, rules: expect.anything() });
  });
});

describe("calculateItem — kitchen base cabinet 600×720×560 (hand-verified)", () => {
  const r = base();
  it("derives variables", () => {
    expect(r.variables).toMatchObject({ W: 600, H: 720, D: 560, t: 18, doors: 1, shelves: 1 });
  });
  it("produces the estimated panel list", () => {
    expect(r.panels.map((p) => [p.name, p.qtyPerUnit, p.length, p.width])).toEqual([
      ["Side", 2, 720, 560], ["Bottom", 1, 564, 560], ["Top rail", 2, 564, 100],
      ["Shelf", 1, 562, 540], ["Back", 1, 718, 598], ["Door", 1, 717, 594],
    ]);
  });
  it("estimates sheets per board material incl. waste", () => {
    expect(r.boards.map((b) => [b.materialCode, b.netAreaM2, b.sheets, b.cost])).toEqual([
      ["MLM-18-WHT", 1.5385, 1, 145], ["HDF-6-WHT", 0.4294, 1, 55], ["MDF-18-HG", 0.4259, 1, 320],
    ]);
  });
  it("calculates edge banding meters", () => {
    expect(r.edges).toEqual([expect.objectContaining({ materialCode: "EDG-1-WHT", netMeters: 6.316, grossMeters: 6.9476, cost: 17.37 })]);
  });
  it("calculates hardware", () => {
    expect(r.hardware.map((h) => [h.materialCode, h.qty, h.cost])).toEqual([["HNG-SC", 2, 36], ["HDL-AL-160", 1, 25], ["LEG-ADJ", 4, 24]]);
  });
  it("calculates processing, labour, overhead, cost and price", () => {
    expect(r.costs).toMatchObject({
      boards: 520, edges: 17.37, hardware: 85, materials: 622.37,
      cutting: 60, edgeLabor: 10.42, laborHours: 1.85, labor: 83.25, installHours: 0.75, installation: 45,
      direct: 821.04, overhead: 98.52, total: 919.56, unit: 919.56,
    });
    expect(r.pricing).toMatchObject({ mode: "MARKUP", profitPct: 35, unitPrice: 1241.41, lineTotal: 1241.41, profit: 321.85 });
    expect(r.estimate).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe("calculateItem — behaviour", () => {
  it("is deterministic", () => {
    expect(base({ quantity: 3 })).toEqual(base({ quantity: 3 }));
  });
  it("shares sheets across quantity instead of multiplying per unit", () => {
    const r = base({ quantity: 4 });
    expect(r.boards.find((b) => b.materialCode === "MLM-18-WHT")!.sheets).toBe(3); // 1.5385*4*1.12/2.9768 = 2.32 → 3
    expect(r.hardware.find((h) => h.materialCode === "HNG-SC")!.qty).toBe(8);
    expect(r.pricing.lineTotal).toBeCloseTo(r.pricing.unitPrice * 4, 2);
  });
  it("switches to two doors above 600mm", () => {
    expect(base({ width: 800 }).variables.doors).toBe(2);
  });
  it("supports AREA board costing and MARGIN pricing", () => {
    const r = base({ settings: { ...DEFAULT_PRICING_SETTINGS, boardCostMode: "AREA", pricingMode: "MARGIN", profitPct: 25 } });
    expect(r.boards[0].cost).toBeCloseTo((1.5385 * 1.12 / 2.9768) * 145, 1);
    expect(r.pricing.lineTotal).toBeCloseTo(r.costs.total / 0.75, 1);
  });
  it("uses the selected material for a slot and rejects category mismatches", () => {
    const r = base({ slotMaterials: { BODY: "MLM-18-OAK" } });
    expect(r.boards[0]).toMatchObject({ materialCode: "MLM-18-OAK", cost: 175 });
    expect(() => base({ slotMaterials: { BODY: "HNG-SC" } })).toThrow(PricingError);
  });
  it("warns when dimensions exceed template limits or the sheet size", () => {
    const r = calculateItem({ rules: tpl("WRD-HINGED"), width: 2000, height: 2600, depth: 600, quantity: 1, materials, settings: DEFAULT_PRICING_SETTINGS });
    expect(r.warnings.some((w) => w.includes("exceeds the template maximum"))).toBe(true);
    expect(r.warnings.some((w) => w.includes("does not fit sheet"))).toBe(true);
  });
  it("validates inputs", () => {
    expect(() => base({ quantity: 0 })).toThrow(/Quantity/);
    expect(() => base({ width: 0 })).toThrow(/width/);
  });
});

describe("quotation totals & discounts", () => {
  it("applies discount then VAT", () => {
    const t = calculateQuotationTotals({ lines: [{ lineTotal: 1000, cost: 700 }, { lineTotal: 250, cost: 250 }], discountPct: 10, vatPct: 15 });
    expect(t).toEqual({
      subtotal: 1250, discountPct: 10, discountAmount: 125, taxable: 1125, vatPct: 15, vatAmount: 168.75,
      total: 1293.75, totalCost: 950, grossProfit: 175, grossMarginPct: 15.56,
    });
  });
  it("flags discounts above the configured limit", () => {
    expect(discountNeedsApproval(5, { maxDiscountPct: 5 })).toBe(false);
    expect(discountNeedsApproval(5.5, { maxDiscountPct: 5 })).toBe(true);
  });
});
