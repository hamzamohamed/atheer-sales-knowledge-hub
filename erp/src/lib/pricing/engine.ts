/**
 * Deterministic furniture & interior pricing engine.
 *
 * Pure functions only: identical inputs always yield identical outputs.
 * Quantities produced here are ESTIMATES derived from template rules — they are not a
 * verified manufacturing cutting list (that is produced after site measurement and
 * design approval, using an optimiser).
 */
import { evaluate } from "./expression";
import type { TemplateRules } from "./template-schema";

export type PricingSettings = {
  vatPct: number;
  wastePct: number;
  edgeWastePct: number;
  boardCostMode: "FULL_SHEETS" | "AREA";
  cuttingCostPerSheet: number;
  edgeBandingLaborPerMeter: number;
  laborRatePerHour: number;
  installRatePerHour: number;
  overheadPct: number;
  pricingMode: "MARKUP" | "MARGIN";
  profitPct: number;
  maxDiscountPct: number;
  transportFee: number;
};

export type EngineMaterial = {
  code: string;
  name: string;
  nameAr: string;
  category: "BOARD" | "EDGE_BANDING" | "HARDWARE" | "ACCESSORY" | "FINISH";
  unit: "SHEET" | "METER" | "PIECE" | "SQM";
  price: number;
  sheetLength?: number | null;
  sheetWidth?: number | null;
  thickness?: number | null;
};

export type ItemInput = {
  rules: TemplateRules;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  params?: Record<string, number>;
  /** slot key → material code; falls back to the slot default. */
  slotMaterials?: Record<string, string>;
  materials: Record<string, EngineMaterial>;
  settings: PricingSettings;
};

export type PanelLine = {
  name: string; nameAr: string; slot: string; materialCode: string;
  qtyPerUnit: number; length: number; width: number;
  areaM2PerUnit: number; edgeMetersPerUnit: number; fitsSheet: boolean;
};
export type BoardLine = {
  materialCode: string; name: string; nameAr: string; unit: string;
  netAreaM2: number; grossAreaM2: number; sheetAreaM2: number | null;
  sheets: number | null; unitPrice: number; cost: number;
};
export type EdgeLine = { materialCode: string; name: string; nameAr: string; netMeters: number; grossMeters: number; unitPrice: number; cost: number };
export type HardwareLine = { name: string; nameAr: string; materialCode: string; materialName: string; qty: number; unitPrice: number; cost: number };

export type ItemBreakdown = {
  estimate: true;
  inputs: { width: number; height: number; depth: number; quantity: number; params: Record<string, number>; slotMaterials: Record<string, string> };
  variables: Record<string, number>;
  panels: PanelLine[];
  boards: BoardLine[];
  edges: EdgeLine[];
  hardware: HardwareLine[];
  costs: {
    boards: number; edges: number; hardware: number; materials: number;
    cutting: number; edgeLabor: number;
    laborHours: number; labor: number;
    installHours: number; installation: number;
    direct: number; overhead: number; total: number; unit: number;
  };
  pricing: { mode: "MARKUP" | "MARGIN"; profitPct: number; profit: number; unitPrice: number; lineTotal: number };
  settingsUsed: PricingSettings;
  warnings: string[];
};

export class PricingError extends Error {}

/** Round half away from zero to 2 decimals (SAR halalas). */
export const round2 = (n: number) => Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100;
const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;

export function calculateItem(input: ItemInput): ItemBreakdown {
  const { rules, settings, materials } = input;
  const warnings: string[] = [];
  const qty = Math.trunc(input.quantity);
  if (!(qty >= 1)) throw new PricingError("Quantity must be at least 1");
  for (const [k, v] of [["width", input.width], ["height", input.height], ["depth", input.depth]] as const) {
    if (!(v > 0)) throw new PricingError(`${k} must be greater than 0`);
  }
  const L = rules.limits ?? {};
  const check = (v: number, min: number | undefined, max: number | undefined, label: string) => {
    if (min !== undefined && v < min) warnings.push(`${label} ${v}mm is below the template minimum ${min}mm`);
    if (max !== undefined && v > max) warnings.push(`${label} ${v}mm exceeds the template maximum ${max}mm`);
  };
  check(input.width, L.minW, L.maxW, "Width");
  check(input.height, L.minH, L.maxH, "Height");
  check(input.depth, L.minD, L.maxD, "Depth");

  // 1. Resolve variables.
  const params: Record<string, number> = {};
  for (const p of rules.params) {
    let v = input.params?.[p.key] ?? p.default;
    if (p.min !== undefined && v < p.min) v = p.min;
    if (p.max !== undefined && v > p.max) v = p.max;
    params[p.key] = v;
  }
  const vars: Record<string, number> = { W: input.width, H: input.height, D: input.depth, ...params };
  for (const v of rules.variables) vars[v.key] = evaluate(v.expr, vars);

  // 2. Resolve slot materials.
  const slotMaterials: Record<string, string> = {};
  const slotMaterial = (slotKey: string): EngineMaterial => {
    const slot = rules.slots.find((s) => s.key === slotKey);
    if (!slot) throw new PricingError(`Unknown material slot "${slotKey}"`);
    const code = input.slotMaterials?.[slotKey] || slot.defaultMaterialCode;
    const m = materials[code];
    if (!m) throw new PricingError(`Material "${code}" for slot "${slotKey}" is not available`);
    if (m.category !== slot.category)
      throw new PricingError(`Material "${code}" (${m.category}) does not match slot "${slotKey}" (${slot.category})`);
    slotMaterials[slotKey] = code;
    return m;
  };

  // 3. Panels (per unit).
  const panels: PanelLine[] = [];
  for (const p of rules.panels) {
    const pq = Math.max(0, Math.ceil(evaluate(p.qty, vars)));
    if (pq === 0) continue;
    const length = Math.round(evaluate(p.length, vars));
    const width = Math.round(evaluate(p.width, vars));
    if (length <= 0 || width <= 0) {
      warnings.push(`Panel "${p.name}" has a non-positive size (${length}×${width}) and was skipped`);
      continue;
    }
    const m = slotMaterial(p.slot);
    let fits = true;
    if (m.unit === "SHEET" && m.sheetLength && m.sheetWidth) {
      const a = Math.max(length, width), b = Math.min(length, width);
      fits = a <= Math.max(m.sheetLength, m.sheetWidth) && b <= Math.min(m.sheetLength, m.sheetWidth);
      if (!fits) warnings.push(`Panel "${p.name}" ${length}×${width}mm does not fit sheet ${m.sheetLength}×${m.sheetWidth}mm (${m.code}) — needs a joint or special board`);
    }
    if (p.edgeLong || p.edgeShort) slotMaterial(p.edgeSlot ?? "EDGE");
    panels.push({
      name: p.name, nameAr: p.nameAr, slot: p.slot, materialCode: m.code,
      qtyPerUnit: pq, length, width,
      areaM2PerUnit: round4((pq * length * width) / 1e6),
      edgeMetersPerUnit: round4((pq * (p.edgeLong * length + p.edgeShort * width)) / 1000),
      fitsSheet: fits,
    });
  }

  // 4. Boards (whole line quantity).
  const boardAgg = new Map<string, number>();
  for (const p of panels) boardAgg.set(p.materialCode, (boardAgg.get(p.materialCode) ?? 0) + p.areaM2PerUnit * qty);
  const boards: BoardLine[] = [];
  for (const [code, net] of boardAgg) {
    const m = materials[code];
    const gross = net * (1 + settings.wastePct / 100);
    let sheetArea: number | null = null, sheets: number | null = null, cost: number;
    if (m.unit === "SHEET") {
      if (!m.sheetLength || !m.sheetWidth) throw new PricingError(`Sheet material "${code}" has no sheet size`);
      sheetArea = (m.sheetLength * m.sheetWidth) / 1e6;
      sheets = Math.ceil(round4(gross / sheetArea));
      cost = settings.boardCostMode === "FULL_SHEETS" ? sheets * m.price : (gross / sheetArea) * m.price;
    } else if (m.unit === "SQM") {
      cost = gross * m.price;
    } else {
      throw new PricingError(`Panel material "${code}" must be priced per SHEET or SQM`);
    }
    boards.push({
      materialCode: code, name: m.name, nameAr: m.nameAr, unit: m.unit,
      netAreaM2: round4(net), grossAreaM2: round4(gross),
      sheetAreaM2: sheetArea === null ? null : round4(sheetArea), sheets,
      unitPrice: m.price, cost: round2(cost),
    });
  }

  // 5. Edge banding.
  const edgeAgg = new Map<string, number>();
  rules.panels.forEach((rp) => {
    const line = panels.find((p) => p.name === rp.name);
    if (!line || line.edgeMetersPerUnit === 0) return;
    const code = slotMaterials[rp.edgeSlot ?? "EDGE"];
    edgeAgg.set(code, (edgeAgg.get(code) ?? 0) + line.edgeMetersPerUnit * qty);
  });
  const edges: EdgeLine[] = [];
  for (const [code, net] of edgeAgg) {
    const m = materials[code];
    if (m.unit !== "METER") throw new PricingError(`Edge banding "${code}" must be priced per METER`);
    const gross = net * (1 + settings.edgeWastePct / 100);
    edges.push({ materialCode: code, name: m.name, nameAr: m.nameAr, netMeters: round4(net), grossMeters: round4(gross), unitPrice: m.price, cost: round2(gross * m.price) });
  }

  // 6. Hardware & accessories.
  const hardware: HardwareLine[] = [];
  for (const h of rules.hardware) {
    const perUnit = Math.max(0, Math.ceil(evaluate(h.qty, vars)));
    if (perUnit === 0) continue;
    const m = slotMaterial(h.slot);
    const total = perUnit * qty;
    hardware.push({ name: h.name, nameAr: h.nameAr, materialCode: m.code, materialName: m.name, qty: total, unitPrice: m.price, cost: round2(total * m.price) });
  }

  // 7. Processing, labour, installation, overhead.
  const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));
  const boardsCost = sum(boards.map((b) => b.cost));
  const edgesCost = sum(edges.map((e) => e.cost));
  const hardwareCost = sum(hardware.map((h) => h.cost));
  const materialsCost = round2(boardsCost + edgesCost + hardwareCost);
  // Cutting is charged per sheet processed; area-priced boards count in standard
  // 2440×1220 mm sheet equivalents.
  const STD_SHEET_M2 = 2.9768;
  const sheetCount = boards.reduce((a, b) => a + (b.sheets ?? Math.ceil(b.grossAreaM2 / STD_SHEET_M2)), 0);
  const cutting = round2(sheetCount * settings.cuttingCostPerSheet);
  const edgeLabor = round2(edges.reduce((a, e) => a + e.grossMeters, 0) * settings.edgeBandingLaborPerMeter);
  const laborHours = round4(Math.max(0, evaluate(rules.laborHours, vars)) * qty);
  const labor = round2(laborHours * settings.laborRatePerHour);
  const installHours = round4(Math.max(0, evaluate(rules.installHours, vars)) * qty);
  const installation = round2(installHours * settings.installRatePerHour);
  const direct = round2(materialsCost + cutting + edgeLabor + labor + installation);
  const overhead = round2(direct * (settings.overheadPct / 100));
  const total = round2(direct + overhead);

  // 8. Selling price.
  let priceTotal: number;
  if (settings.pricingMode === "MARGIN") {
    if (settings.profitPct >= 100) throw new PricingError("Margin must be below 100%");
    priceTotal = total / (1 - settings.profitPct / 100);
  } else {
    priceTotal = total * (1 + settings.profitPct / 100);
  }
  const unitPrice = round2(priceTotal / qty);
  const lineTotal = round2(unitPrice * qty);

  return {
    estimate: true,
    inputs: { width: input.width, height: input.height, depth: input.depth, quantity: qty, params, slotMaterials },
    variables: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, round4(v)])),
    panels, boards, edges, hardware,
    costs: {
      boards: boardsCost, edges: edgesCost, hardware: hardwareCost, materials: materialsCost,
      cutting, edgeLabor, laborHours, labor, installHours, installation,
      direct, overhead, total, unit: round2(total / qty),
    },
    pricing: { mode: settings.pricingMode, profitPct: settings.profitPct, profit: round2(lineTotal - total), unitPrice, lineTotal },
    settingsUsed: settings,
    warnings,
  };
}

export type QuotationTotalsInput = {
  lines: { lineTotal: number; cost: number }[];
  discountPct: number;
  vatPct: number;
};

export type QuotationTotals = {
  subtotal: number; discountPct: number; discountAmount: number; taxable: number;
  vatPct: number; vatAmount: number; total: number; totalCost: number; grossProfit: number; grossMarginPct: number;
};

export function calculateQuotationTotals({ lines, discountPct, vatPct }: QuotationTotalsInput): QuotationTotals {
  if (discountPct < 0 || discountPct > 100) throw new PricingError("Discount must be between 0 and 100%");
  if (vatPct < 0 || vatPct > 100) throw new PricingError("VAT must be between 0 and 100%");
  const subtotal = round2(lines.reduce((a, l) => a + l.lineTotal, 0));
  const discountAmount = round2(subtotal * (discountPct / 100));
  const taxable = round2(subtotal - discountAmount);
  const vatAmount = round2(taxable * (vatPct / 100));
  const total = round2(taxable + vatAmount);
  const totalCost = round2(lines.reduce((a, l) => a + l.cost, 0));
  const grossProfit = round2(taxable - totalCost);
  return {
    subtotal, discountPct, discountAmount, taxable, vatPct, vatAmount, total, totalCost, grossProfit,
    grossMarginPct: taxable > 0 ? round2((grossProfit / taxable) * 100) : 0,
  };
}

/** Is the requested discount within the user's own authority? */
export function discountNeedsApproval(discountPct: number, settings: Pick<PricingSettings, "maxDiscountPct">) {
  return discountPct > settings.maxDiscountPct;
}
