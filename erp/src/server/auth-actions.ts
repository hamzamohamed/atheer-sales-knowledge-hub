"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, getCurrentUser, verifyPassword } from "@/lib/auth/session";
import { audit, type ActionResult } from "@/lib/server-utils";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/i18n";

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

// Simple in-memory throttle per email (per server instance).
const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(fd: FormData): Promise<ActionResult<{ to: string }>> {
  const parsed = loginSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, error: "Invalid email or password" };
  const { email, password } = parsed.data;
  const a = attempts.get(email);
  if (a && a.until > Date.now()) return { ok: false, error: "Too many attempts. Try again in a few minutes." };

  const user = await db.user.findUnique({ where: { email } });
  const ok = user && user.active && (await verifyPassword(password, user.passwordHash));
  if (!ok) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(email, { n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
    await audit(db, user?.id ?? null, "auth.login_failed", "User", user?.id, { email });
    return { ok: false, error: "Invalid email or password" };
  }
  attempts.delete(email);
  await createSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(db, user.id, "auth.login", "User", user.id);
  return { ok: true, data: { to: user.kind === "CUSTOMER" ? "/portal" : "/dashboard" } };
}

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await audit(db, u.id, "auth.logout", "User", u.id);
  await destroySession();
  redirect("/login");
}

export async function setLocaleAction(locale: "ar" | "en") {
  (await cookies()).set(LOCALE_COOKIE, locale === "en" ? "en" : "ar", { path: "/", maxAge: 31536000, sameSite: "lax" });
  const u = await getCurrentUser();
  if (u) await db.user.update({ where: { id: u.id }, data: { locale } });
}

export async function setThemeAction(theme: "light" | "dark") {
  (await cookies()).set(THEME_COOKIE, theme === "dark" ? "dark" : "light", { path: "/", maxAge: 31536000, sameSite: "lax" });
}

export async function markNotificationsReadAction() {
  const u = await getCurrentUser();
  if (!u) return;
  await db.notification.updateMany({ where: { userId: u.id, read: false }, data: { read: true } });
}
