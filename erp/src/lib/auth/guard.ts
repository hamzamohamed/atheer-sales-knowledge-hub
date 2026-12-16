import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "./session";
import type { Permission } from "./permissions";

export class AuthzError extends Error {
  constructor(public code: "UNAUTHENTICATED" | "FORBIDDEN", message?: string) {
    super(message ?? code);
  }
}

export const PASSWORD_PAGE = "/account/password";

export const can = (u: CurrentUser | null, p: Permission) => !!u && (u.permissions.has(p) || u.permissions.has("*"));

/** For pages: redirects to login / forbidden page. */
export async function requireStaffPage(permission?: Permission): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.mustChangePassword) redirect(PASSWORD_PAGE);
  if (u.kind !== "STAFF") redirect("/portal");
  if (permission && !can(u, permission)) redirect("/forbidden");
  return u;
}

export async function requireCustomerPage(): Promise<CurrentUser & { customerId: string }> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.mustChangePassword) redirect(PASSWORD_PAGE);
  if (u.kind !== "CUSTOMER" || !u.customerId) redirect("/dashboard");
  return u as CurrentUser & { customerId: string };
}

/** For server actions: throws instead of redirecting. */
export async function requireStaff(...permissions: Permission[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AuthzError("UNAUTHENTICATED");
  if (u.kind !== "STAFF") throw new AuthzError("FORBIDDEN");
  if (u.mustChangePassword) throw new AuthzError("FORBIDDEN", "Password change required · يجب تغيير كلمة المرور أولًا");
  for (const p of permissions) if (!can(u, p)) throw new AuthzError("FORBIDDEN", `Missing permission: ${p}`);
  return u;
}

/** Record-level rule: staff without `customers.readAll` only see customers assigned to them. */
export function customerScope(u: CurrentUser) {
  if (can(u, "customers.readAll")) return {};
  return { ownerId: u.employeeId ?? "__none__" };
}

/**
 * Measurement visits: the customer's owner (or customers.readAll) plus the assigned surveyor.
 * Note: an empty relation filter inside OR evaluates to false in Prisma, so readAll short-circuits.
 */
export function measurementScope(u: CurrentUser) {
  if (can(u, "customers.readAll")) return {};
  return { OR: [{ customer: customerScope(u) }, ...(u.employeeId ? [{ surveyorId: u.employeeId }] : [])] };
}
