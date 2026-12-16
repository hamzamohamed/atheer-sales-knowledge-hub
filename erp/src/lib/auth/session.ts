import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { resolvePermissions } from "./permissions";

export const SESSION_COOKIE = "erp_session";
const SESSION_DAYS = 7;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const ua = (await headers()).get("user-agent")?.slice(0, 250) ?? null;
  await db.session.create({ data: { id: hashToken(token), userId, expiresAt, userAgent: ua } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: expiresAt,
  });
}

/** Hash of the current request's session token (to keep this session while revoking the others). */
export async function currentSessionId() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  kind: "STAFF" | "CUSTOMER";
  locale: string;
  customerId: string | null;
  employeeId: string | null;
  roleName: string | null;
  mustChangePassword: boolean;
  permissions: Set<string>;
};

/** Loads the session user once per request. Expired/invalid sessions resolve to null. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: {
      user: {
        include: {
          role: true,
          permissionOverrides: true,
          employee: { include: { department: true } },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active) return null;
  const u = session.user;
  const permissions =
    u.kind === "STAFF"
      ? resolvePermissions({
          rolePermissions: u.role?.permissions ?? [],
          departmentPermissions: u.employee?.department?.permissions ?? [],
          overrides: u.permissionOverrides.map((o) => ({ permission: o.permission, effect: o.effect })),
        })
      : new Set<string>();
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    kind: u.kind,
    locale: u.locale,
    customerId: u.customerId,
    employeeId: u.employee?.id ?? null,
    roleName: u.role?.name ?? null,
    mustChangePassword: u.mustChangePassword,
    permissions,
  };
});
