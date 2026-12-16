"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, currentSessionId, destroySession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth/session";
import { containsEmailName, passwordSchema } from "@/lib/auth/password-policy";
import { PASSWORD_PAGE } from "@/lib/auth/guard";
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
  const to = user.mustChangePassword ? PASSWORD_PAGE : user.kind === "CUSTOMER" ? "/portal" : "/dashboard";
  return { ok: true, data: { to } };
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

const changeSchema = z
  .object({ current: z.string().min(1), password: passwordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords do not match · كلمتا المرور غير متطابقتين" })
  .refine((d) => d.password !== d.current, { path: ["password"], message: "Choose a new password · اختر كلمة مرور جديدة" });

// Throttle wrong current-password attempts per user (per server instance).
const changeAttempts = new Map<string, { n: number; until: number }>();

/** Self-service password change for staff and customers. Other sessions of the user are signed out. */
export async function changeOwnPasswordAction(fd: FormData): Promise<ActionResult<{ to: string }>> {
  const u = await getCurrentUser();
  if (!u) return { ok: false, error: "unauthenticated" };
  const a = changeAttempts.get(u.id);
  if (a && a.until > Date.now()) return { ok: false, error: "Too many attempts. Try again in a few minutes. · محاولات كثيرة، حاول بعد دقائق." };
  const parsed = changeSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const d = parsed.data;
  if (containsEmailName(d.password, u.email)) return { ok: false, error: "Do not use your email name in the password · لا تستخدم اسم بريدك في كلمة المرور" };
  const user = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await verifyPassword(d.current, user.passwordHash))) {
    const n = (a?.n ?? 0) + 1;
    changeAttempts.set(u.id, { n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
    await audit(db, u.id, "user.password_change_failed", "User", u.id);
    return { ok: false, error: "Current password is incorrect · كلمة المرور الحالية غير صحيحة" };
  }
  changeAttempts.delete(u.id);
  const keep = await currentSessionId();
  const passwordHash = await hashPassword(d.password);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() } });
    await tx.session.deleteMany({ where: { userId: u.id, ...(keep ? { id: { not: keep } } : {}) } });
    await audit(tx, u.id, "user.password_changed", "User", u.id);
  });
  return { ok: true, message: "تم تغيير كلمة المرور · Password changed", data: { to: u.kind === "CUSTOMER" ? "/portal" : "/dashboard" } };
}
