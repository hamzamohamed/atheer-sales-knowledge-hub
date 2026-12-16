"use server";
import { containsEmailName, passwordSchema } from "@/lib/auth/password-policy";
import { z } from "zod";
import { db, num } from "@/lib/db";
import { can, customerScope, measurementScope, requireStaff } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/session";
import {
  audit, BusinessRuleError, getBusinessSettings, getPricingSettings, nextNumber, notify, toActionError, type ActionResult,
} from "@/lib/server-utils";
import { assertEditable, assertQuotationAccess, computeItem, recalcQuotation, sanitizeBreakdown, type SafeBreakdown } from "./pricing-service";
import { discountNeedsApproval, round2 } from "@/lib/pricing/engine";
import { depositInvoiceAmounts } from "@/lib/finance/rules";
import type { Prisma } from "@/generated/prisma/client";

const fdObj = (fd: FormData) => Object.fromEntries(fd) as Record<string, string>;
const optStr = z.string().trim().optional().transform((v) => (v ? v : undefined));

// ───────────── Customers ─────────────

const customerSchema = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().regex(/^[+0-9 ]{8,16}$/, "Invalid phone"),
  email: z.string().trim().email().optional().or(z.literal("").transform(() => undefined)),
  city: optStr, address: optStr, source: optStr, notes: optStr,
  status: z.enum(["LEAD", "PROSPECT", "ACTIVE", "INACTIVE"]).default("LEAD"),
  ownerId: optStr,
});

export async function createCustomerAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const u = await requireStaff("customers.write");
    const data = customerSchema.parse(fdObj(fd));
    const ownerId = can(u, "customers.readAll") ? data.ownerId ?? u.employeeId ?? undefined : u.employeeId ?? undefined;
    const c = await db.$transaction(async (tx) => {
      const code = await nextNumber(tx, "CUS");
      const c = await tx.customer.create({ data: { ...data, ownerId, code } });
      await audit(tx, u.id, "customer.create", "Customer", c.id, { code, name: c.name });
      return c;
    });
    return { ok: true, data: { id: c.id } };
  } catch (e) { return toActionError(e); }
}

export async function updateCustomerAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("customers.write");
    const id = z.string().parse(fd.get("id"));
    const data = customerSchema.parse(fdObj(fd));
    const existing = await db.customer.findFirst({ where: { id, ...customerScope(u) } });
    if (!existing) throw new BusinessRuleError("Customer not found");
    if (!can(u, "customers.readAll")) delete data.ownerId;
    await db.$transaction(async (tx) => {
      await tx.customer.update({ where: { id }, data });
      await audit(tx, u.id, "customer.update", "Customer", id, data);
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

/**
 * Permanently deletes a lead / prospect. Only allowed while the record has no business history
 * (quotations, measurement visits, invoices, payments, projects) and no portal login, so no
 * financial or contractual trail is ever lost. A snapshot is kept in the audit log.
 */
export async function deleteCustomerAction(fd: FormData): Promise<ActionResult<{ deleted: true }>> {
  try {
    const u = await requireStaff("customers.delete");
    const { id, confirm } = z.object({ id: z.string().min(1), confirm: z.string().optional() }).parse(fdObj(fd));
    if (confirm !== "yes") throw new BusinessRuleError("Please confirm the permanent deletion · يرجى تأكيد الحذف النهائي");
    await db.$transaction(async (tx) => {
      const c = await tx.customer.findFirst({
        where: { id, ...customerScope(u) },
        include: { login: { select: { id: true } }, _count: { select: { quotations: true, measurements: true, invoices: true, payments: true, projects: true } } },
      });
      if (!c) throw new BusinessRuleError("Customer not found · العميل غير موجود");
      if (c.status !== "LEAD" && c.status !== "PROSPECT") {
        throw new BusinessRuleError("Only leads and prospects can be deleted · لا يمكن حذف إلا العملاء المحتملين");
      }
      const history = Object.values(c._count).reduce((a, b) => a + b, 0);
      if (history > 0) {
        throw new BusinessRuleError("This customer has quotations, visits, invoices or projects and cannot be deleted; set the status to Inactive instead · لدى العميل عروض أو زيارات أو فواتير أو مشاريع ولا يمكن حذفه؛ غيّر حالته إلى غير نشط");
      }
      if (c.login) throw new BusinessRuleError("This customer has a portal login and cannot be deleted · لدى العميل حساب بوابة ولا يمكن حذفه");
      await tx.customer.delete({ where: { id } });
      await audit(tx, u.id, "customer.delete", "Customer", id, {
        code: c.code, name: c.name, phone: c.phone, email: c.email, city: c.city, status: c.status, source: c.source,
      });
    });
    return { ok: true, data: { deleted: true } };
  } catch (e) { return toActionError(e); }
}

export async function createPortalLoginAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("customers.portalAccess");
    const { customerId, email, password } = z
      .object({ customerId: z.string(), email: z.string().trim().toLowerCase().email(), password: passwordSchema })
      .parse(fdObj(fd));
    if (containsEmailName(password, email)) throw new BusinessRuleError("Do not use the email name in the password · لا تستخدم اسم البريد في كلمة المرور");
    const c = await db.customer.findUnique({ where: { id: customerId }, include: { login: true } });
    if (!c) throw new BusinessRuleError("Customer not found");
    if (c.login) throw new BusinessRuleError("This customer already has a portal login");
    await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, name: c.name, kind: "CUSTOMER", customerId, passwordHash: await hashPassword(password), mustChangePassword: true },
      });
      await audit(tx, u.id, "customer.portal_login_created", "Customer", customerId, { userId: user.id, email });
    });
    return { ok: true, message: "تم إنشاء حساب البوابة · Portal login created" };
  } catch (e) { return toActionError(e); }
}

export async function resetPortalPasswordAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("customers.portalAccess");
    const { customerId, password } = z.object({ customerId: z.string(), password: passwordSchema }).parse(fdObj(fd));
    const login = await db.user.findFirst({ where: { customerId, kind: "CUSTOMER" } });
    if (!login) throw new BusinessRuleError("This customer has no portal login");
    if (containsEmailName(password, login.email)) throw new BusinessRuleError("Do not use the email name in the password · لا تستخدم اسم البريد في كلمة المرور");
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: login.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
      await tx.session.deleteMany({ where: { userId: login.id } });
      await audit(tx, u.id, "customer.portal_password_reset", "Customer", customerId, { userId: login.id });
    });
    return { ok: true, message: "تم تعيين كلمة مرور مؤقتة للعميل · Temporary password set" };
  } catch (e) { return toActionError(e); }
}

// ───────────── Pricing calculator ─────────────

const calcSchema = z.object({
  templateId: z.string().min(1),
  width: z.coerce.number().int().positive().max(20000),
  height: z.coerce.number().int().positive().max(20000),
  depth: z.coerce.number().int().positive().max(5000),
  quantity: z.coerce.number().int().min(1).max(1000),
  params: z.record(z.string(), z.coerce.number()).optional(),
  slotMaterials: z.record(z.string(), z.string()).optional(),
});

export async function calculateAction(input: unknown): Promise<ActionResult<SafeBreakdown>> {
  try {
    const u = await requireStaff("pricing.calculate");
    const data = calcSchema.parse(input);
    const { breakdown } = await computeItem(data);
    return { ok: true, data: sanitizeBreakdown(breakdown, can(u, "pricing.viewCost")) };
  } catch (e) { return toActionError(e); }
}

export async function addCalculatedItemAction(input: unknown): Promise<ActionResult<{ quotationId: string }>> {
  try {
    const u = await requireStaff("quotes.write", "pricing.calculate");
    const data = calcSchema
      .extend({ customerId: z.string().optional(), quotationId: z.string().optional(), description: z.string().trim().max(200).optional() })
      .parse(input);
    const result = await db.$transaction(async (tx) => {
      let quotationId = data.quotationId;
      if (quotationId) {
        await assertQuotationAccess(tx, u, quotationId);
        const q = await tx.quotation.findUnique({ where: { id: quotationId }, include: { customer: true } });
        if (!q) throw new BusinessRuleError("Quotation not found");
        assertEditable(q.status);
      } else {
        if (!data.customerId) throw new BusinessRuleError("Choose a customer or an existing draft quotation");
        const cust = await tx.customer.findFirst({ where: { id: data.customerId, ...customerScope(u) } });
        if (!cust) throw new BusinessRuleError("Customer not found");
        const [ps, bs] = await Promise.all([getPricingSettings(tx), getBusinessSettings(tx)]);
        const q = await tx.quotation.create({
          data: {
            number: await nextNumber(tx, "QT"), customerId: cust.id, vatPct: ps.vatPct, createdById: u.id,
            validUntil: new Date(Date.now() + bs.quoteValidityDays * 86400_000),
          },
        });
        quotationId = q.id;
        await audit(tx, u.id, "quotation.create", "Quotation", q.id, { number: q.number });
      }
      const { template, breakdown } = await computeItem(data, tx);
      const count = await tx.quotationItem.count({ where: { quotationId } });
      await tx.quotationItem.create({
        data: {
          quotationId: quotationId!, templateId: template.id,
          description: data.description || template.nameAr + " — " + template.name,
          width: data.width, height: data.height, depth: data.depth, quantity: data.quantity,
          breakdown: breakdown as unknown as Prisma.InputJsonValue,
          unitPrice: breakdown.pricing.unitPrice, lineTotal: breakdown.pricing.lineTotal, unitCost: breakdown.costs.unit,
          sortOrder: count,
        },
      });
      await recalcQuotation(tx, quotationId!);
      await audit(tx, u.id, "quotation.item_added", "Quotation", quotationId, { template: template.code, dims: [data.width, data.height, data.depth], qty: data.quantity, lineTotal: breakdown.pricing.lineTotal });
      return { quotationId: quotationId! };
    });
    return { ok: true, data: result };
  } catch (e) { return toActionError(e); }
}

// ───────────── Quotations ─────────────

export async function addServiceLineAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("quotes.write");
    const d = z.object({ quotationId: z.string(), description: z.string().trim().min(2), amount: z.coerce.number().positive(), cost: z.coerce.number().min(0).default(0) }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      await assertQuotationAccess(tx, u, d.quotationId);
      const q = await tx.quotation.findUniqueOrThrow({ where: { id: d.quotationId } });
      assertEditable(q.status);
      const count = await tx.quotationItem.count({ where: { quotationId: q.id } });
      await tx.quotationItem.create({
        data: {
          quotationId: q.id, description: d.description, width: 0, height: 0, depth: 0, quantity: 1,
          breakdown: { type: "SERVICE" }, unitPrice: round2(d.amount), lineTotal: round2(d.amount), unitCost: round2(d.cost), sortOrder: count,
        },
      });
      await recalcQuotation(tx, q.id);
      await audit(tx, u.id, "quotation.service_added", "Quotation", q.id, d);
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function removeQuotationItemAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("quotes.write");
    const itemId = z.string().parse(fd.get("itemId"));
    await db.$transaction(async (tx) => {
      const item = await tx.quotationItem.findUniqueOrThrow({ where: { id: itemId }, include: { quotation: true } });
      await assertQuotationAccess(tx, u, item.quotationId);
      assertEditable(item.quotation.status);
      await tx.quotationItem.delete({ where: { id: itemId } });
      await recalcQuotation(tx, item.quotationId);
      await audit(tx, u.id, "quotation.item_removed", "Quotation", item.quotationId, { description: item.description, lineTotal: num(item.lineTotal) });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function updateQuotationTermsAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("quotes.write");
    const d = z.object({
      quotationId: z.string(),
      discountPct: z.coerce.number().min(0).max(100),
      title: optStr, notes: optStr,
      isPreliminary: z.enum(["true", "false"]).transform((v) => v === "true"),
    }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      await assertQuotationAccess(tx, u, d.quotationId);
      const q = await tx.quotation.findUniqueOrThrow({ where: { id: d.quotationId }, include: { customer: { include: { measurements: true } } } });
      assertEditable(q.status);
      const bs = await getBusinessSettings(tx);
      if (bs.finalQuoteRequiresMeasurement && !d.isPreliminary && !q.customer.measurements.some((m) => m.status === "COMPLETED"))
        throw new BusinessRuleError("A final quotation requires a completed site measurement for this customer");
      await tx.quotation.update({
        where: { id: q.id },
        data: { discountPct: d.discountPct, title: d.title, notes: d.notes, isPreliminary: d.isPreliminary, discountApprovedBy: null },
      });
      await recalcQuotation(tx, q.id);
      await audit(tx, u.id, "quotation.terms_updated", "Quotation", q.id, d);
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

export async function setQuotationStatusAction(fd: FormData): Promise<ActionResult> {
  try {
    const d = z.object({ quotationId: z.string(), status: z.enum(["SENT", "APPROVED", "REJECTED", "DRAFT"]) }).parse(fdObj(fd));
    const u = await requireStaff(d.status === "APPROVED" ? "quotes.approve" : "quotes.write");
    await db.$transaction(async (tx) => {
      await assertQuotationAccess(tx, u, d.quotationId);
      const q = await tx.quotation.findUniqueOrThrow({ where: { id: d.quotationId }, include: { items: true } });
      const allowed: Record<string, string[]> = { DRAFT: ["SENT"], SENT: ["APPROVED", "REJECTED", "DRAFT"], REJECTED: ["DRAFT"], APPROVED: [], EXPIRED: ["DRAFT"], PRELIMINARY: ["SENT"] };
      if (!allowed[q.status]?.includes(d.status)) throw new BusinessRuleError(`Cannot move quotation from ${q.status} to ${d.status}`);
      if (d.status === "SENT" && q.items.length === 0) throw new BusinessRuleError("Quotation has no items");
      const data: Prisma.QuotationUpdateInput = { status: d.status };
      if (d.status === "APPROVED") {
        if (q.isPreliminary) throw new BusinessRuleError("Preliminary quotations cannot be approved. Mark it as final after the site measurement.");
        const ps = await getPricingSettings(tx);
        if (discountNeedsApproval(num(q.discountPct), ps)) {
          if (!can(u, "quotes.approveDiscount")) throw new BusinessRuleError(`Discount above ${ps.maxDiscountPct}% needs a user with discount-approval permission`);
          data.discountApprovedBy = u.id;
        }
        data.approvedAt = new Date();
        data.approvedById = u.id;
      }
      await tx.quotation.update({ where: { id: q.id }, data });
      await audit(tx, u.id, `quotation.${d.status.toLowerCase()}`, "Quotation", q.id, { from: q.status, to: d.status, total: num(q.total) });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

/**
 * Converts an APPROVED quotation into a project and issues the deposit invoice
 * (default 70%), crediting paid-but-unsettled measurement fees per policy.
 */
export async function convertToProjectAction(fd: FormData): Promise<ActionResult<{ projectId: string }>> {
  try {
    const u = await requireStaff("projects.write", "finance.invoice");
    const quotationId = z.string().parse(fd.get("quotationId"));
    const res = await db.$transaction(async (tx) => {
      await assertQuotationAccess(tx, u, quotationId);
      const q = await tx.quotation.findUniqueOrThrow({ where: { id: quotationId }, include: { project: true, customer: true } });
      if (q.status !== "APPROVED") throw new BusinessRuleError("Only approved quotations can become projects");
      if (q.project) throw new BusinessRuleError("A project already exists for this quotation");
      const bs = await getBusinessSettings(tx);
      const project = await tx.project.create({
        data: {
          code: await nextNumber(tx, "PRJ"), name: q.title || `${q.customer.name} — ${q.number}`,
          customerId: q.customerId, quotationId: q.id, contractValue: q.total, status: "AWAITING_DEPOSIT",
          managerId: u.employeeId, startDate: new Date(),
        },
      });
      // Measurement fee credit: paid measurement invoices not yet settled in another project.
      const paidVisits = await tx.measurementAppointment.findMany({
        where: { customerId: q.customerId, settledInProjectId: null, invoice: { status: "PAID" } },
        include: { invoice: true },
      });
      const credit = paidVisits.reduce((a, m) => a + num(m.invoice?.total), 0);
      const dep = depositInvoiceAmounts({ contractTotal: num(q.total), vatPct: num(q.vatPct), depositPct: bs.depositPct, measurementCredit: credit, policy: bs.measurementFeePolicy });
      const inv = await tx.invoice.create({
        data: {
          number: await nextNumber(tx, "INV"), customerId: q.customerId, projectId: project.id, type: "DEPOSIT",
          description: `دفعة مقدمة ${bs.depositPct}% — ${q.number}` + (dep.credit ? ` (بعد خصم رسوم القياس ${dep.credit} ر.س)` : ""),
          subtotal: dep.subtotal, credit: dep.credit, vatPct: q.vatPct, vatAmount: dep.vatAmount, total: dep.total,
          dueDate: new Date(Date.now() + 7 * 86400_000), createdById: u.id,
        },
      });
      if (bs.measurementFeePolicy === "CREDIT_AGAINST_DEPOSIT" && dep.credit > 0)
        await tx.measurementAppointment.updateMany({ where: { id: { in: paidVisits.map((m) => m.id) } }, data: { settledInProjectId: project.id } });
      if (bs.measurementFeePolicy === "NON_REFUNDABLE")
        await tx.measurementAppointment.updateMany({ where: { id: { in: paidVisits.map((m) => m.id) } }, data: { settledInProjectId: project.id } });
      await tx.customer.update({ where: { id: q.customerId }, data: { status: "ACTIVE" } });
      await tx.projectEvent.create({ data: { projectId: project.id, type: "CREATED", message: `تم إنشاء المشروع من ${q.number} وإصدار فاتورة العربون ${inv.number} (${dep.total} ر.س)`, userId: u.id } });
      const tasks = ["التصميم النهائي والمخططات", "اعتماد العميل للتصميم", "قائمة القص المعتمدة", "مراجعة توفر الخامات", "التصنيع", "التوصيل والتركيب"];
      await tx.task.createMany({ data: tasks.map((title, i) => ({ title, projectId: project.id, sortOrder: i, assigneeId: u.employeeId })) });
      await audit(tx, u.id, "project.create", "Project", project.id, { quotation: q.number, deposit: dep });
      return { projectId: project.id };
    });
    return { ok: true, data: res };
  } catch (e) { return toActionError(e); }
}

// ───────────── Measurements ─────────────

export async function bookMeasurementAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("measurements.write");
    const d = z.object({
      customerId: z.string(), scheduledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), address: z.string().trim().min(3),
      surveyorId: optStr, notes: optStr, fee: z.coerce.number().min(0).optional(),
    }).parse(fdObj(fd));
    await db.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({ where: { id: d.customerId, ...customerScope(u) } });
      if (!cust) throw new BusinessRuleError("Customer not found");
      const bs = await getBusinessSettings(tx);
      const fee = d.fee ?? bs.measurementFee;
      const { splitVat } = await import("@/lib/finance/rules");
      const split = splitVat(fee, bs.vatPct, bs.measurementFeeIncludesVat);
      const inv = await tx.invoice.create({
        data: {
          number: await nextNumber(tx, "INV"), customerId: cust.id, type: "MEASUREMENT", description: "رسوم زيارة القياس",
          subtotal: split.subtotal, vatPct: bs.vatPct, vatAmount: split.vatAmount, total: split.total, createdById: u.id,
        },
      });
      const m = await tx.measurementAppointment.create({
        data: {
          number: await nextNumber(tx, "MS"), customerId: cust.id, scheduledAt: new Date(`${d.scheduledAt}:00+03:00`),
          address: d.address, fee: split.total, invoiceId: inv.id, surveyorId: d.surveyorId, notes: d.notes,
        },
      });
      if (cust.status === "LEAD") await tx.customer.update({ where: { id: cust.id }, data: { status: "PROSPECT" } });
      await audit(tx, u.id, "measurement.book", "MeasurementAppointment", m.id, { number: m.number, invoice: inv.number, fee: split.total });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function setMeasurementStatusAction(fd: FormData): Promise<ActionResult> {
  try {
    const d = z.object({ id: z.string(), status: z.enum(["DISPATCHED", "COMPLETED", "CANCELLED"]), measurements: optStr, surveyorId: optStr }).parse(fdObj(fd));
    const u = await requireStaff(d.status === "DISPATCHED" ? "measurements.dispatch" : "measurements.write");
    await db.$transaction(async (tx) => {
      // Visible to the customer's owner (or readAll) and to the assigned surveyor.
      const m = await tx.measurementAppointment.findFirstOrThrow({ where: { id: d.id, ...measurementScope(u) }, include: { invoice: true, customer: true } });
      const allowed: Record<string, string[]> = { REQUESTED: ["CANCELLED"], PAID: ["DISPATCHED", "CANCELLED"], DISPATCHED: ["COMPLETED", "CANCELLED"], COMPLETED: [], CANCELLED: [] };
      if (d.status === "DISPATCHED" && m.status === "REQUESTED")
        throw new BusinessRuleError("Cannot dispatch: no recorded payment evidence for the measurement fee");
      if (!allowed[m.status].includes(d.status)) throw new BusinessRuleError(`Cannot move visit from ${m.status} to ${d.status}`);
      if (d.status === "DISPATCHED" && m.invoice?.status !== "PAID") throw new BusinessRuleError("Cannot dispatch: measurement invoice is not fully paid");
      const data: Prisma.MeasurementAppointmentUpdateInput = { status: d.status };
      if (d.status === "DISPATCHED" && d.surveyorId) data.surveyor = { connect: { id: d.surveyorId } };
      if (d.status === "COMPLETED") data.measurements = { notes: d.measurements ?? "", recordedAt: new Date().toISOString(), recordedBy: u.name };
      await tx.measurementAppointment.update({ where: { id: m.id }, data });
      if (d.status === "DISPATCHED") {
        const surveyor = d.surveyorId ?? m.surveyorId;
        if (surveyor) {
          const emp = await tx.employee.findUnique({ where: { id: surveyor } });
          if (emp) await notify(tx, [emp.userId], `Measurement visit ${m.number}`, `${m.customer.name} — ${m.address}`, "/measurements");
        }
      }
      await audit(tx, u.id, `measurement.${d.status.toLowerCase()}`, "MeasurementAppointment", m.id, { from: m.status, to: d.status });
    });
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

// ───────────── Materials & templates ─────────────

export async function upsertMaterialAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("materials.manage");
    const d = z.object({
      id: optStr,
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,30}$/),
      name: z.string().trim().min(2), nameAr: z.string().trim().min(2),
      category: z.enum(["BOARD", "EDGE_BANDING", "HARDWARE", "ACCESSORY", "FINISH"]),
      unit: z.enum(["SHEET", "METER", "PIECE", "SQM"]),
      sheetLength: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
      sheetWidth: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
      thickness: z.coerce.number().positive().optional().or(z.literal("").transform(() => undefined)),
      price: z.coerce.number().min(0),
      supplierId: optStr,
    }).parse(fdObj(fd));
    if (d.unit === "SHEET" && (!d.sheetLength || !d.sheetWidth)) throw new BusinessRuleError("Sheet materials need sheet length and width");
    await db.$transaction(async (tx) => {
      const { id, ...rest } = d;
      if (id) {
        const before = await tx.material.findUniqueOrThrow({ where: { id } });
        await tx.material.update({ where: { id }, data: rest });
        if (num(before.price) !== d.price)
          await tx.materialPrice.create({ data: { materialId: id, price: d.price, recordedById: u.id, note: `Changed from ${num(before.price)}` } });
        await audit(tx, u.id, "material.update", "Material", id, { before: { price: num(before.price) }, after: rest });
      } else {
        const m = await tx.material.create({ data: rest });
        await tx.materialPrice.create({ data: { materialId: m.id, price: d.price, recordedById: u.id, note: "Initial price" } });
        await audit(tx, u.id, "material.create", "Material", m.id, rest);
      }
    });
    return { ok: true, message: "تم الحفظ · Saved" };
  } catch (e) { return toActionError(e); }
}

export async function saveTemplateAction(fd: FormData): Promise<ActionResult> {
  try {
    const u = await requireStaff("templates.manage");
    const d = z.object({ id: optStr, code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,30}$/), name: z.string().min(2), nameAr: z.string().min(2), category: z.string().min(2), rules: z.string() }).parse(fdObj(fd));
    let json: unknown;
    try { json = JSON.parse(d.rules); } catch { throw new BusinessRuleError("Rules must be valid JSON"); }
    const { parseTemplateRules } = await import("@/lib/pricing/template-schema");
    const parsed = parseTemplateRules(json);
    if (!parsed.ok) throw new BusinessRuleError(parsed.errors.join("; "));
    const rules = parsed.rules as unknown as Prisma.InputJsonValue;
    await db.$transaction(async (tx) => {
      const t = d.id
        ? await tx.productTemplate.update({ where: { id: d.id }, data: { code: d.code, name: d.name, nameAr: d.nameAr, category: d.category, rules } })
        : await tx.productTemplate.create({ data: { code: d.code, name: d.name, nameAr: d.nameAr, category: d.category, rules } });
      await audit(tx, u.id, d.id ? "template.update" : "template.create", "ProductTemplate", t.id, { code: d.code });
    });
    return { ok: true, message: "تم التحقق من القالب وحفظه · Template saved" };
  } catch (e) { return toActionError(e); }
}
