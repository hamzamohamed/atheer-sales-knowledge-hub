import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_PRICING_SETTINGS } from "@/lib/pricing/default-data";
import type { PricingSettings } from "@/lib/pricing/engine";
import { DEFAULT_BUSINESS_SETTINGS, type BusinessSettings } from "@/lib/finance/rules";
import { AuthzError } from "@/lib/auth/guard";
import { ZodError } from "zod";

type Tx = Prisma.TransactionClient | typeof db;

export async function audit(
  tx: Tx,
  userId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  data?: unknown,
) {
  let ip: string | null = null;
  try {
    ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  } catch {
    /* outside a request (seed) */
  }
  await tx.auditLog.create({
    data: { userId, action, entity, entityId: entityId ?? null, data: (data ?? undefined) as Prisma.InputJsonValue, ip },
  });
}

/** Atomic, gap-free per-prefix sequence, e.g. QT-2026-00012. */
export async function nextNumber(tx: Tx, prefix: string) {
  const year = new Intl.DateTimeFormat("en", { timeZone: "Asia/Riyadh", year: "numeric" }).format(new Date());
  const key = `${prefix}-${year}`;
  const c = await tx.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } });
  return `${key}-${String(c.value).padStart(5, "0")}`;
}

export async function getPricingSettings(tx: Tx = db): Promise<PricingSettings> {
  const row = await tx.setting.findUnique({ where: { key: "pricing" } });
  return { ...DEFAULT_PRICING_SETTINGS, ...((row?.value as Partial<PricingSettings>) ?? {}) };
}

export async function getBusinessSettings(tx: Tx = db): Promise<BusinessSettings> {
  const row = await tx.setting.findUnique({ where: { key: "business" } });
  return { ...DEFAULT_BUSINESS_SETTINGS, ...((row?.value as Partial<BusinessSettings>) ?? {}) };
}

export async function notify(tx: Tx, userIds: string[], title: string, body?: string, link?: string) {
  if (!userIds.length) return;
  await tx.notification.createMany({ data: userIds.map((userId) => ({ userId, title, body, link })) });
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Uniform error mapping for server actions — never leaks stack traces. */
export function toActionError(e: unknown): { ok: false; error: string } {
  if (e instanceof AuthzError) return { ok: false, error: e.code === "FORBIDDEN" ? `forbidden: ${e.message}` : "unauthenticated" };
  if (e instanceof ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  if (e instanceof Error && (e.name === "PricingError" || e.name === "BusinessRuleError" || e.name === "ExpressionError"))
    return { ok: false, error: e.message };
  if (e instanceof BusinessRuleError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Unexpected server error" };
}

export class BusinessRuleError extends Error {
  name = "BusinessRuleError";
}
