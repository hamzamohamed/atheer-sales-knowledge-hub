import "server-only";
import { db, num } from "@/lib/db";
import { buildStatement, type StatementEntry } from "@/lib/finance/rules";
import { round2 } from "@/lib/pricing/engine";

/**
 * Customer financial account: invoices, payments, refunds, running statement,
 * outstanding balance and unapplied credit. Never includes internal costs.
 */
export async function customerAccount(customerId: string) {
  const [invoices, payments] = await Promise.all([
    db.invoice.findMany({ where: { customerId }, include: { allocations: true, project: { select: { code: true } } }, orderBy: { issueDate: "desc" } }),
    db.payment.findMany({ where: { customerId }, include: { allocations: { include: { invoice: { select: { number: true } } } } }, orderBy: { receivedAt: "desc" } }),
  ]);
  const entries: StatementEntry[] = [];
  for (const i of invoices) {
    if (i.status === "VOID") continue;
    entries.push({ date: i.issueDate, type: "INVOICE", ref: i.number, description: i.description, debit: num(i.total), credit: 0 });
  }
  for (const p of payments) {
    if (p.kind === "PAYMENT") entries.push({ date: p.receivedAt, type: "PAYMENT", ref: p.number, description: `${p.method}${p.reference ? " · " + p.reference : ""}`, debit: 0, credit: num(p.amount) });
    else entries.push({ date: p.receivedAt, type: "REFUND", ref: p.number, description: p.note ?? "Refund", debit: num(p.amount), credit: 0 });
  }
  const statement = buildStatement(entries);
  const inv = invoices.map((i) => {
    const paid = round2(i.allocations.reduce((a, x) => a + num(x.amount), 0));
    return { ...i, paid, outstanding: i.status === "VOID" ? 0 : round2(num(i.total) - paid) };
  });
  const outstanding = round2(inv.reduce((a, i) => a + i.outstanding, 0));
  const totalInvoiced = round2(inv.filter((i) => i.status !== "VOID").reduce((a, i) => a + num(i.total), 0));
  const totalPaid = round2(payments.filter((p) => p.kind === "PAYMENT").reduce((a, p) => a + num(p.amount), 0));
  const totalRefunded = round2(payments.filter((p) => p.kind === "REFUND").reduce((a, p) => a + num(p.amount), 0));
  const unapplied = round2(totalPaid - totalRefunded - round2(inv.reduce((a, i) => a + i.paid, 0)));
  const deposits = round2(inv.filter((i) => i.type === "DEPOSIT").reduce((a, i) => a + i.paid, 0));
  return { invoices: inv, payments, statement, outstanding, totalInvoiced, totalPaid, totalRefunded, unapplied, deposits };
}
