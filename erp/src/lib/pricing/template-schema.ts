import { z } from "zod";
import { checkExpression } from "./expression";

/**
 * Parametric product template rules.
 * Built-in variables: W, H, D (mm) — width, height, depth of one unit.
 * `variables` are evaluated in order and may reference earlier ones.
 * `params` are user-adjustable numeric inputs (e.g. shelves) with defaults.
 */
export const materialSlotSchema = z.object({
  key: z.string().regex(/^[A-Z_][A-Z0-9_]*$/),
  label: z.string(),
  labelAr: z.string(),
  category: z.enum(["BOARD", "EDGE_BANDING", "HARDWARE", "ACCESSORY", "FINISH"]),
  defaultMaterialCode: z.string(),
});

export const panelSchema = z.object({
  name: z.string(),
  nameAr: z.string(),
  slot: z.string(),
  qty: z.string(),
  length: z.string(),
  width: z.string(),
  // Number of banded edges along the length (0-2) and along the width (0-2).
  edgeLong: z.number().int().min(0).max(2).default(0),
  edgeShort: z.number().int().min(0).max(2).default(0),
  edgeSlot: z.string().optional(),
});

export const hardwareSchema = z.object({
  name: z.string(),
  nameAr: z.string(),
  slot: z.string(),
  qty: z.string(),
});

export const templateRulesSchema = z.object({
  params: z
    .array(z.object({ key: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/), label: z.string(), labelAr: z.string(), default: z.number(), min: z.number().optional(), max: z.number().optional() }))
    .default([]),
  variables: z.array(z.object({ key: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/), expr: z.string() })).default([]),
  slots: z.array(materialSlotSchema).min(1),
  panels: z.array(panelSchema).min(1),
  hardware: z.array(hardwareSchema).default([]),
  laborHours: z.string().default("0"),
  installHours: z.string().default("0"),
  limits: z
    .object({ minW: z.number(), maxW: z.number(), minH: z.number(), maxH: z.number(), minD: z.number(), maxD: z.number() })
    .partial()
    .default({}),
});

export type TemplateRules = z.infer<typeof templateRulesSchema>;

/** Parses rules and statically validates every expression and slot reference. */
export function parseTemplateRules(input: unknown): { ok: true; rules: TemplateRules } | { ok: false; errors: string[] } {
  const parsed = templateRulesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  }
  const rules = parsed.data;
  const errors: string[] = [];
  const slotKeys = new Set(rules.slots.map((s) => s.key));
  const names = ["W", "H", "D", ...rules.params.map((p) => p.key)];
  for (const v of rules.variables) {
    const err = checkExpression(v.expr, names);
    if (err) errors.push(`variables.${v.key}: ${err}`);
    names.push(v.key);
  }
  for (const p of rules.panels) {
    for (const f of ["qty", "length", "width"] as const) {
      const err = checkExpression(p[f], names);
      if (err) errors.push(`panels.${p.name}.${f}: ${err}`);
    }
    if (!slotKeys.has(p.slot)) errors.push(`panels.${p.name}: unknown slot "${p.slot}"`);
    if ((p.edgeLong || p.edgeShort) && !slotKeys.has(p.edgeSlot ?? "EDGE"))
      errors.push(`panels.${p.name}: unknown edge slot "${p.edgeSlot ?? "EDGE"}"`);
  }
  for (const h of rules.hardware) {
    const err = checkExpression(h.qty, names);
    if (err) errors.push(`hardware.${h.name}.qty: ${err}`);
    if (!slotKeys.has(h.slot)) errors.push(`hardware.${h.name}: unknown slot "${h.slot}"`);
  }
  for (const f of ["laborHours", "installHours"] as const) {
    const err = checkExpression(rules[f], names);
    if (err) errors.push(`${f}: ${err}`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, rules };
}
