import { z } from "zod";

export const PASSWORD_MIN = 10;

/** Shared password rules for every place a password is set (self-service, admin reset, new accounts). */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters · كلمة المرور ${PASSWORD_MIN} أحرف على الأقل`)
  .max(128, "Password is too long · كلمة المرور طويلة جدًا")
  .refine((v) => /[A-Za-z\u0600-\u06FF]/.test(v) && /\d/.test(v), "Use letters and numbers · استخدم حروفًا وأرقامًا");

/** Rejects passwords that contain the account's email name (e.g. "sales" in sales@…). */
export function containsEmailName(password: string, email: string) {
  const name = email.split("@")[0]?.toLowerCase() ?? "";
  return name.length >= 4 && password.toLowerCase().includes(name);
}
