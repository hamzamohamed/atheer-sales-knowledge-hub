"use server";
import { containsEmailName, passwordSchema } from "@/lib/auth/password-policy";
import { z } from "zod";
import { db, num } from "@/lib/db";
import { can, customerScope, requireStaff, AuthzError } from "@/lib/auth/guard";
import { getCurrentUser, hashPassword } from "@/lib/auth/session";
import { audit, BusinessRuleError, getBusinessSettings, nextNumber, notify, toActionError, type ActionResult } from "@/lib/server-utils";
import { invoiceStatusFor, splitVat } from "@/lib/finance/rules";
import { projectGateData } from "./project-service";
import { round2 } from "@/lib/pricing/engine";
import { isValidPermission } from "@/lib/auth/permissions";
import type { Prisma } from "@/generated/prisma/client";

const fdObj = (fd: FormData) => Object.fromEntries(fd) as Record<string, string>;
const optStr = z.string().trim().optional().transform((v) => (v ? v : undefined));
type Tx = Prisma.TransactionClient;

// ───────────── Finance ─────────────

async function invoicePaid(tx: Tx, invoiceId: string) {
  const agg = await tx.paymentAllocation.aggregate({ where: { invoiceId }, _sum: { amount: true } });
  return num(agg._sum.amount);
}

async function refreshInvoice(tx: Tx, invoiceId: string) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { measurement: true, project: true } });
  if (inv.status === "VOID") return;
  const paid = await invoicePaid(tx, invoiceId);
  const status = invoiceStatusFor(num(inv.total), paid);
  await tx.invoice.update({ where: { id: invoiceId }, data: { status } });
  if (status === "PAID" && inv.measurement && inv.measurement.status === "REQUESTED")
    await tx.measurementAppointment.update({ where: { id: inv.measurement.id }, data: { status: "PAID" } });
  if (status === "PAID" && inv.type === "DEPOSIT" && inv.project?.status === "AWAITING_DEPOSIT") {
    await tx.project.update({ where: { id: inv.project.id }, data: { status: inv.project.designApproved ? "READY_FOR_MANUFACTURING" : "DESIGN" } });
    await tx.projectEvent.create({ data: { projectId: inv.project.id, type: "DEPOSIT_PAID", message: `تم سداد فاتورة العربون ${inv.number} بالكامل` } });
  }
}

export async function recordPaymentAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("finance.payment");
    const d = z.object({
      customerId: z.string(), invoiceId: optStr,
      amount: z.coerce.number().positive().max(100_000_000),
      method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "MADA", "OTHER"]),
      evidence: z.string().trim().min(3, "Payment evidence (receipt / transfer reference) is required"),
      reference: optStr, note: optStr,
    }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      const cust = await tx.customer.findUniqueOrThrow({ where: { id: d.customerId } });
      const pay = await tx.payment.create({
        data: { number: await nextNumber(tx, "PAY"), customerId: cust.id, method: d.method, amount: round2(d.amount), evidence: d.evidence, reference: d.reference, note: d.note, recordedById: u.id },
      });
      // Allocate to the chosen invoice, then oldest open invoices; any remainder stays as customer credit.
      let remaining = round2(d.amount);
      const open = await tx.invoice.findMany({ where: { customerId: cust.id, status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, orderBy: { issueDate: "asc" } });
      if (d.invoiceId) {
        const idx = open.findIndex((i) => i.id === d.invoiceId);
        if (idx < 0) throw new BusinessRuleError("Selected invoice is not open for this customer");
        open.unshift(...open.splice(idx, 1));
      }
      const allocations: { invoice: string; amount: number }[] = [];
      for (const inv of open) {
        if (remaining <= 0) break;
        const outstanding = round2(num(inv.total) - (await invoicePaid(tx, inv.id)));
        if (outstanding <= 0) continue;
        const amt = Math.min(outstanding, remaining);
        await tx.paymentAllocation.create({ data: { paymentId: pay.id, invoiceId: inv.id, amount: amt } });
        allocations.push({ invoice: inv.number, amount: amt });
        remaining = round2(remaining - amt);
        await refreshInvoice(tx, inv.id);
      }
      await audit(tx, u.id, "payment.record", "Payment", pay.id, { number: pay.number, amount: d.amount, method: d.method, evidence: d.evidence, allocations, unallocated: remaining });
    });
    return { ok: true, message: "تم تسجيل الدفعة · Payment recorded" };
  } catch (e) { return toActionError(e); }
}

export async function recordRefundAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("finance.payment");
    const d = z.object({ customerId: z.string(), amount: z.coerce.number().positive(), method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "MADA", "OTHER"]), evidence: z.string().trim().min(3), note: optStr }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      const [inv, pays] = await Promise.all([
        tx.invoice.aggregate({ where: { customerId: d.customerId, status: { not: "VOID" } }, _sum: { total: true } }),
        tx.payment.findMany({ where: { customerId: d.customerId } }),
      ]);
      const credit = round2(pays.reduce((a, p) => a + (p.kind === "PAYMENT" ? num(p.amount) : -num(p.amount)), 0) - num(inv._sum.total));
      if (d.amount > credit) throw new BusinessRuleError(`Refund exceeds the customer's credit balance (${credit} SAR)`);
      const p = await tx.payment.create({ data: { number: await nextNumber(tx, "RF"), kind: "REFUND", customerId: d.customerId, method: d.method, amount: round2(d.amount), evidence: d.evidence, note: d.note, recordedById: u.id } });
      await audit(tx, u.id, "payment.refund", "Payment", p.id, d);
    });
    return { ok: true, message: "تم تسجيل الاسترداد · Refund recorded" };
  } catch (e) { return toActionError(e); }
}

export async function createInvoiceAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("finance.invoice");
    const d = z.object({
      customerId: z.string(), projectId: optStr, type: z.enum(["PROGRESS", "FINAL", "OTHER"]), description: z.string().trim().min(3),
      amount: z.coerce.number().positive(), vatInclusive: z.enum(["true", "false"]).transform((v) => v === "true"),
    }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      const bs = await getBusinessSettings(tx);
      const s = splitVat(d.amount, bs.vatPct, d.vatInclusive);
      const inv = await tx.invoice.create({ data: { number: await nextNumber(tx, "INV"), customerId: d.customerId, projectId: d.projectId, type: d.type, description: d.description, subtotal: s.subtotal, vatPct: bs.vatPct, vatAmount: s.vatAmount, total: s.total, createdById: u.id, dueDate: new Date(Date.now() + 14 * 86400_000) } });
      await audit(tx, u.id, "invoice.create", "Invoice", inv.id, { number: inv.number, ...s });
    });
    return { ok: true, message: "تم إصدار الفاتورة · Invoice issued" };
  } catch (e) { return toActionError(e); }
}

export async function voidInvoiceAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("finance.invoice");
    const id = z.string().parse(fd.get("invoiceId"));
    await db.$transaction(async (tx) => {
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id }, include: { allocations: true } });
      if (inv.allocations.length) throw new BusinessRuleError("Invoices with recorded payments cannot be voided");
      await tx.invoice.update({ where: { id }, data: { status: "VOID" } });
      await audit(tx, u.id, "invoice.void", "Invoice", id, { number: inv.number, total: num(inv.total) });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

// ───────────── Projects ─────────────

/** Record-level rule: staff without customers.readAll may only act on projects of their own customers. */
async function assertProjectAccess(tx: Tx, u: Awaited<ReturnType<typeof requireStaff>>, projectId: string) {
  const p = await tx.project.findFirst({ where: { id: projectId, customer: customerScope(u) }, select: { id: true } });
  if (!p) throw new BusinessRuleError("Project not found");
}

export async function approveDesignAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("projects.approveDesign");
    const id = z.string().parse(fd.get("projectId"));
    await db.$transaction(async (tx) => {
      await assertProjectAccess(tx, u, id);
      const { project, gate } = await projectGateData(tx, id);
      if (project.designApproved) throw new BusinessRuleError("Design already approved");
      const depositOk = !gate.reasons.includes("DEPOSIT_NOT_PAID");
      await tx.project.update({ where: { id }, data: { designApproved: true, designApprovedAt: new Date(), designApprovedBy: u.id, ...(depositOk && project.status === "DESIGN" ? { status: "READY_FOR_MANUFACTURING" } : {}) } });
      await tx.projectEvent.create({ data: { projectId: id, type: "DESIGN_APPROVED", message: `اعتمد ${u.name} التصميم`, userId: u.id } });
      await audit(tx, u.id, "project.design_approved", "Project", id);
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

const FLOW = ["DESIGN", "AWAITING_DEPOSIT", "READY_FOR_MANUFACTURING", "MANUFACTURING", "DELIVERY", "INSTALLATION", "COMPLETED"] as const;

export async function advanceProjectAction(fd: FormData): Promise<ActionResult> {
  try {
    const d = z.object({ projectId: z.string(), to: z.enum(["MANUFACTURING", "DELIVERY", "INSTALLATION", "COMPLETED", "CANCELLED"]) }).parse(fdObj(fd));
    const u = await requireStaff(d.to === "MANUFACTURING" ? "projects.releaseManufacturing" : "projects.write");
    await db.$transaction(async (tx) => {
      await assertProjectAccess(tx, u, d.projectId);
      const { project, gate } = await projectGateData(tx, d.projectId);
      if (d.to === "MANUFACTURING") {
        if (!gate.allowed) throw new BusinessRuleError(`Manufacturing blocked: ${gate.reasons.join(", ")} (required deposit ${gate.requiredDeposit} SAR, paid ${gate.paid} SAR)`);
        if (!["READY_FOR_MANUFACTURING", "DESIGN"].includes(project.status)) throw new BusinessRuleError(`Cannot release from ${project.status}`);
      } else if (d.to !== "CANCELLED") {
        const from = FLOW.indexOf(project.status as (typeof FLOW)[number]);
        if (FLOW.indexOf(d.to) !== from + 1) throw new BusinessRuleError(`Cannot move project from ${project.status} to ${d.to}`);
      }
      await tx.project.update({ where: { id: project.id }, data: { status: d.to } });
      await tx.projectEvent.create({ data: { projectId: project.id, type: "STATUS", message: `${project.status} → ${d.to}`, userId: u.id } });
      await audit(tx, u.id, "project.status", "Project", project.id, { from: project.status, to: d.to });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function updateProjectDatesAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("projects.write");
    const d = z.object({ projectId: z.string(), dueDate: optStr, installationDate: optStr, managerId: optStr }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      await assertProjectAccess(tx, u, d.projectId);
      await tx.project.update({ where: { id: d.projectId }, data: { dueDate: d.dueDate ? new Date(`${d.dueDate}T12:00:00+03:00`) : null, installationDate: d.installationDate ? new Date(`${d.installationDate}T12:00:00+03:00`) : null, managerId: d.managerId ?? null } });
      await audit(tx, u.id, "project.update", "Project", d.projectId, d);
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

export async function createTaskAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("projects.write");
    const d = z.object({ projectId: optStr, title: z.string().trim().min(2), assigneeId: optStr, priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"), dueDate: optStr }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      if (d.projectId) await assertProjectAccess(tx, u, d.projectId);
      const t = await tx.task.create({ data: { title: d.title, projectId: d.projectId, assigneeId: d.assigneeId, priority: d.priority, dueDate: d.dueDate ? new Date(`${d.dueDate}T12:00:00+03:00`) : undefined } });
      if (d.assigneeId) {
        const emp = await tx.employee.findUnique({ where: { id: d.assigneeId } });
        if (emp && emp.userId !== u.id) await notify(tx, [emp.userId], `New task: ${d.title}`, undefined, d.projectId ? `/projects/${d.projectId}` : "/me");
      }
      await audit(tx, u.id, "task.create", "Task", t.id, d);
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function moveTaskAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff();
    const d = z.object({ taskId: z.string(), status: z.enum(["TODO", "IN_PROGRESS", "REVIEW", "DONE"]) }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      const task = await tx.task.findUniqueOrThrow({ where: { id: d.taskId } });
      // Assignees may move their own tasks; otherwise projects.write + project access is required.
      if (task.assigneeId !== u.employeeId) {
        if (!can(u, "projects.write")) throw new AuthzError("FORBIDDEN", "Missing permission: projects.write");
        if (task.projectId) await assertProjectAccess(tx, u, task.projectId);
      }
      const t = await tx.task.update({ where: { id: d.taskId }, data: { status: d.status } });
      await audit(tx, u.id, "task.move", "Task", t.id, d);
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

// ───────────── HR & employees ─────────────

const employeeSchema = z.object({
  name: z.string().trim().min(2), email: z.string().trim().toLowerCase().email(),
  jobTitle: z.string().trim().min(2), jobTitleAr: optStr,
  roleId: z.string().min(1), departmentId: optStr, managerId: optStr, phone: optStr, hireDate: optStr,
  monthlySalary: z.coerce.number().min(0).optional().or(z.literal("").transform(() => undefined)),
});

export async function createEmployeeAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const u = await requireStaff("hr.manage");
    const d = employeeSchema.extend({ password: passwordSchema }).parse(fdObj(fd));
    if (containsEmailName(d.password, d.email)) throw new BusinessRuleError("Do not use the email name in the password · لا تستخدم اسم البريد في كلمة المرور");
    if (d.monthlySalary !== undefined && !can(u, "hr.viewSalary")) throw new AuthzError("FORBIDDEN", "hr.viewSalary");
    const role = await db.role.findUniqueOrThrow({ where: { id: d.roleId } });
    if (role.permissions.includes("*") && !can(u, "admin.roles")) throw new AuthzError("FORBIDDEN", "Only role administrators can assign the super-admin role");
    const emp = await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email: d.email, name: d.name, roleId: d.roleId, passwordHash: await hashPassword(d.password), mustChangePassword: true } });
      const emp = await tx.employee.create({
        data: { code: await nextNumber(tx, "EMP"), userId: user.id, jobTitle: d.jobTitle, jobTitleAr: d.jobTitleAr, departmentId: d.departmentId, managerId: d.managerId, phone: d.phone, hireDate: d.hireDate ? new Date(d.hireDate) : undefined, monthlySalary: d.monthlySalary },
      });
      await audit(tx, u.id, "employee.create", "Employee", emp.id, { email: d.email, role: role.key, department: d.departmentId });
      return emp;
    });
    return { ok: true, data: { id: emp.id } };
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002") return { ok: false, error: "Email already in use" };
    return toActionError(e);
  }
}

export async function updateEmployeeAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("hr.manage");
    const d = employeeSchema.omit({ email: true }).extend({ id: z.string(), active: z.enum(["true", "false"]).transform((v) => v === "true") }).parse(fdObj(fd));
    const emp = await db.employee.findUniqueOrThrow({ where: { id: d.id }, include: { user: true } });
    if (d.managerId === d.id) throw new BusinessRuleError("An employee cannot report to themselves");
    const role = await db.role.findUniqueOrThrow({ where: { id: d.roleId } });
    if (role.permissions.includes("*") && !can(u, "admin.roles")) throw new AuthzError("FORBIDDEN", "Only role administrators can assign the super-admin role");
    if (emp.userId === u.id && !d.active) throw new BusinessRuleError("You cannot deactivate your own account");
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: emp.userId }, data: { name: d.name, roleId: d.roleId, active: d.active } });
      await tx.employee.update({
        where: { id: d.id },
        data: {
          jobTitle: d.jobTitle, jobTitleAr: d.jobTitleAr, departmentId: d.departmentId ?? null, managerId: d.managerId ?? null, phone: d.phone,
          hireDate: d.hireDate ? new Date(d.hireDate) : null,
          ...(can(u, "hr.viewSalary") ? { monthlySalary: d.monthlySalary ?? null } : {}),
        },
      });
      if (!d.active) await tx.session.deleteMany({ where: { userId: emp.userId } });
      await audit(tx, u.id, "employee.update", "Employee", d.id, { ...d, monthlySalary: d.monthlySalary !== undefined ? "[redacted]" : undefined });
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

export async function resetPasswordAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("hr.manage");
    const d = z.object({ userId: z.string(), password: passwordSchema }).parse(fdObj(fd));
    const target = await db.user.findUniqueOrThrow({ where: { id: d.userId }, include: { role: true } });
    if (target.kind !== "STAFF") throw new BusinessRuleError("Use the customer page to reset portal logins");
    // Resetting a super-admin's password would hand over their access: only role administrators may do it.
    if (target.role?.permissions.includes("*") && !can(u, "admin.roles")) throw new AuthzError("FORBIDDEN", "Only role administrators can reset an administrator's password");
    if (containsEmailName(d.password, target.email)) throw new BusinessRuleError("Do not use the email name in the password · لا تستخدم اسم البريد في كلمة المرور");
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: d.userId }, data: { passwordHash: await hashPassword(d.password), mustChangePassword: true } });
      await tx.session.deleteMany({ where: { userId: d.userId } });
      await audit(tx, u.id, "user.password_reset", "User", d.userId);
    });
    return { ok: true, message: "تم تعيين كلمة مرور مؤقتة؛ سيُطلب من المستخدم تغييرها · Temporary password set" };
  } catch (e) { return toActionError(e); }
}

/** Individual employee overrides: each permission → inherit | grant | deny. */
export async function setPermissionOverridesAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("admin.roles");
    const userId = z.string().parse(fd.get("userId"));
    if (userId === u.id) throw new BusinessRuleError("You cannot change your own permissions");
    const overrides: { permission: string; effect: "GRANT" | "DENY" }[] = [];
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith("perm:") || (v !== "GRANT" && v !== "DENY")) continue;
      const p = k.slice(5);
      if (!isValidPermission(p)) throw new BusinessRuleError(`Unknown permission ${p}`);
      overrides.push({ permission: p, effect: v });
    }
    await db.$transaction(async (tx) => {
      await tx.userPermissionOverride.deleteMany({ where: { userId } });
      if (overrides.length) await tx.userPermissionOverride.createMany({ data: overrides.map((o) => ({ ...o, userId })) });
      await audit(tx, u.id, "permissions.user_overrides", "User", userId, { overrides });
    });
    return { ok: true, message: "تم حفظ الصلاحيات · Permissions saved" };
  } catch (e) { return toActionError(e); }
}

export async function upsertDepartmentAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("hr.manage");
    const d = z.object({ id: optStr, code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/), name: z.string().trim().min(2), nameAr: z.string().trim().min(2), parentId: optStr }).parse(fdObj(fd));
    const permissions = fd.getAll("permissions").map(String);
    if (permissions.length && !can(u, "admin.roles")) throw new AuthzError("FORBIDDEN", "admin.roles is required to grant department permissions");
    for (const p of permissions) if (!isValidPermission(p)) throw new BusinessRuleError(`Unknown permission ${p}`);
    await db.$transaction(async (tx) => {
      const { id, ...rest } = d;
      const dep = id
        ? await tx.department.update({ where: { id }, data: { ...rest, parentId: rest.parentId ?? null, ...(can(u, "admin.roles") ? { permissions } : {}) } })
        : await tx.department.create({ data: { ...rest, permissions } });
      await audit(tx, u.id, id ? "department.update" : "department.create", "Department", dep.id, { ...rest, permissions });
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

export async function attendanceAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await getCurrentUser();
    if (!u || u.kind !== "STAFF" || !u.employeeId || u.mustChangePassword) throw new AuthzError("FORBIDDEN");
    const kind = z.enum(["IN", "OUT"]).parse(fd.get("kind"));
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
    const date = new Date(`${today}T00:00:00Z`);
    await db.$transaction(async (tx) => {
      const existing = await tx.attendance.findUnique({ where: { employeeId_date: { employeeId: u.employeeId!, date } } });
      if (kind === "IN") {
        if (existing) throw new BusinessRuleError("Already checked in today");
        await tx.attendance.create({ data: { employeeId: u.employeeId!, date, checkIn: new Date() } });
      } else {
        if (!existing) throw new BusinessRuleError("Check in first");
        if (existing.checkOut) throw new BusinessRuleError("Already checked out today");
        await tx.attendance.update({ where: { id: existing.id }, data: { checkOut: new Date() } });
      }
      await audit(tx, u.id, `attendance.check_${kind.toLowerCase()}`, "Attendance", u.employeeId, { date: today });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

// ───────────── Roles & settings ─────────────

export async function upsertRoleAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("admin.roles");
    const d = z.object({ id: optStr, key: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,30}$/), name: z.string().trim().min(2), nameAr: z.string().trim().min(2), description: optStr }).parse(fdObj(fd));
    const permissions = fd.getAll("permissions").map(String);
    for (const p of permissions) if (!isValidPermission(p)) throw new BusinessRuleError(`Unknown permission ${p}`);
    await db.$transaction(async (tx) => {
      if (d.id) {
        const r = await tx.role.findUniqueOrThrow({ where: { id: d.id } });
        if (r.permissions.includes("*")) throw new BusinessRuleError("The super-admin role cannot be edited");
        await tx.role.update({ where: { id: d.id }, data: { name: d.name, nameAr: d.nameAr, description: d.description, permissions } });
        await audit(tx, u.id, "role.update", "Role", d.id, { before: r.permissions, after: permissions });
      } else {
        const r = await tx.role.create({ data: { key: d.key, name: d.name, nameAr: d.nameAr, description: d.description, permissions } });
        await audit(tx, u.id, "role.create", "Role", r.id, { key: d.key, permissions });
      }
    });
    return { ok: true, message: "تم حفظ الدور · Role saved" };
  } catch (e) { return toActionError(e); }
}

export async function updateSettingsAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("admin.settings");
    const n = z.coerce.number().min(0);
    const pricing = z.object({
      vatPct: n.max(100), wastePct: n.max(100), edgeWastePct: n.max(100), boardCostMode: z.enum(["FULL_SHEETS", "AREA"]),
      cuttingCostPerSheet: n, edgeBandingLaborPerMeter: n, laborRatePerHour: n, installRatePerHour: n, overheadPct: n.max(500),
      pricingMode: z.enum(["MARKUP", "MARGIN"]), profitPct: n.max(500), maxDiscountPct: n.max(100), transportFee: n,
    }).parse(fdObj(fd));
    const business = z.object({
      measurementFee: n, depositPct: n.max(100), measurementFeePolicy: z.enum(["CREDIT_AGAINST_DEPOSIT", "NON_REFUNDABLE"]),
      measurementFeeIncludesVat: z.enum(["true", "false"]).transform((v) => v === "true"), quoteValidityDays: z.coerce.number().int().min(1).max(365),
      finalQuoteRequiresMeasurement: z.enum(["true", "false"]).transform((v) => v === "true"),
    }).parse(fdObj(fd));
    if (pricing.pricingMode === "MARGIN" && pricing.profitPct >= 100) throw new BusinessRuleError("Margin must be below 100%");
    await db.$transaction(async (tx) => {
      const before = await tx.setting.findMany({ where: { key: { in: ["pricing", "business"] } } });
      await tx.setting.upsert({ where: { key: "pricing" }, create: { key: "pricing", value: pricing, updatedBy: u.id }, update: { value: pricing, updatedBy: u.id } });
      await tx.setting.upsert({ where: { key: "business" }, create: { key: "business", value: { ...business, vatPct: pricing.vatPct }, updatedBy: u.id }, update: { value: { ...business, vatPct: pricing.vatPct }, updatedBy: u.id } });
      await audit(tx, u.id, "settings.update", "Setting", null, { before: Object.fromEntries(before.map((b) => [b.key, b.value])), after: { pricing, business } });
    });
    return { ok: true, message: "تم حفظ الإعدادات، والعروض الحالية تحتفظ بأسعارها · Settings saved" };
  } catch (e) { return toActionError(e); }
}
