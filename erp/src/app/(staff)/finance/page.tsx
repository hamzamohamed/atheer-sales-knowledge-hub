import Link from "next/link";
import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { Badge, Card, Empty, PageHeader, Select, Button, Stat, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { INVOICE_STATUS, INVOICE_TYPE, METHOD, lbl, tone } from "@/lib/labels";
import { date, money } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Finance" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  await requireStaffPage("finance.read");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "payments" ? "payments" : "invoices";
  const where: Prisma.InvoiceWhereInput = sp.status && sp.status in INVOICE_STATUS ? { status: sp.status as Prisma.InvoiceWhereInput["status"] } : {};
  const [invoices, payments, open] = await Promise.all([
    tab === "invoices" ? db.invoice.findMany({ where, include: { customer: true, allocations: true }, orderBy: { issueDate: "desc" }, take: 300 }) : Promise.resolve([]),
    tab === "payments" ? db.payment.findMany({ include: { customer: true, allocations: { include: { invoice: true } } }, orderBy: { receivedAt: "desc" }, take: 300 }) : Promise.resolve([]),
    db.invoice.findMany({ where: { status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, include: { allocations: true } }),
  ]);
  const outstanding = open.reduce((a, i) => a + num(i.total) - i.allocations.reduce((s, x) => s + num(x.amount), 0), 0);
  const overdue = open.filter((i) => i.dueDate && i.dueDate < new Date());
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const collectedMonth = await db.payment.aggregate({ where: { kind: "PAYMENT", receivedAt: { gte: monthStart } }, _sum: { amount: true } });

  return (
    <div>
      <PageHeader title={t("Invoices & payments", "الفواتير والمدفوعات")} description={t("Payments and refunds are recorded from each customer's financial account.", "تُسجَّل المدفوعات والاستردادات من الحساب المالي لكل عميل.")} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("Receivables", "المستحقات")} value={money(outstanding, locale)} />
        <Stat label={t("Open invoices", "فواتير مفتوحة")} value={open.length} />
        <Stat label={t("Overdue", "متأخرة")} value={overdue.length} tone={overdue.length ? "danger" : undefined} />
        <Stat label={t("Collected this month", "التحصيل هذا الشهر")} value={money(num(collectedMonth._sum.amount), locale)} tone="success" />
      </div>
      <nav className="mb-4 flex gap-1 border-b">
        {(["invoices", "payments"] as const).map((k) => (
          <Link key={k} href={`?tab=${k}`} className={cn("border-b-2 px-3 py-2 text-sm font-semibold", tab === k ? "border-accent" : "border-transparent text-muted-foreground")}>{k === "invoices" ? t("Invoices", "الفواتير") : t("Payments & refunds", "المدفوعات والاستردادات")}</Link>
        ))}
      </nav>
      {tab === "invoices" ? (
        <>
          <form className="mb-3 flex gap-2"><input type="hidden" name="tab" value="invoices" />
            <Select name="status" defaultValue={sp.status ?? ""} className="w-44"><option value="">{t("All statuses", "كل الحالات")}</option>{Object.entries(INVOICE_STATUS).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select>
            <Button variant="outline" type="submit">{t("Filter", "تصفية")}</Button>
          </form>
          <Card>
            {invoices.length === 0 ? <Empty>{t("No invoices", "لا توجد فواتير")}</Empty> : (
              <Table>
                <THead><tr><TH>{t("Invoice", "الفاتورة")}</TH><TH>{t("Customer", "العميل")}</TH><TH>{t("Type", "النوع")}</TH><TH>{t("Issued", "الإصدار")}</TH><TH>{t("Due", "الاستحقاق")}</TH><TH>{t("VAT", "الضريبة")}</TH><TH>{t("Total", "الإجمالي")}</TH><TH>{t("Outstanding", "المتبقي")}</TH><TH>{t("Status", "الحالة")}</TH></tr></THead>
                <TBody>
                  {invoices.map((i) => {
                    const out = i.status === "VOID" ? 0 : num(i.total) - i.allocations.reduce((s, x) => s + num(x.amount), 0);
                    const late = out > 0 && i.dueDate && i.dueDate < new Date();
                    return (
                      <TR key={i.id}>
                        <TD className="ltr text-xs font-semibold">{i.number}</TD>
                        <TD><Link className="text-primary hover:underline" href={`/customers/${i.customerId}?tab=account`}>{i.customer.name}</Link></TD>
                        <TD>{lbl(INVOICE_TYPE, i.type, locale)}</TD>
                        <TD className="whitespace-nowrap text-xs">{date(i.issueDate, locale)}</TD>
                        <TD className={cn("whitespace-nowrap text-xs", late && "font-bold text-destructive")}>{date(i.dueDate, locale)}</TD>
                        <TD className="whitespace-nowrap">{money(i.vatAmount, locale)}</TD>
                        <TD className="whitespace-nowrap">{money(i.total, locale)}</TD>
                        <TD className="whitespace-nowrap font-semibold">{money(out, locale)}</TD>
                        <TD><Badge tone={tone(INVOICE_STATUS, i.status)}>{lbl(INVOICE_STATUS, i.status, locale)}</Badge></TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </Card>
        </>
      ) : (
        <Card>
          {payments.length === 0 ? <Empty>{t("No payments", "لا توجد مدفوعات")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("Receipt", "السند")}</TH><TH>{t("Customer", "العميل")}</TH><TH>{t("Kind", "النوع")}</TH><TH>{t("Method", "الطريقة")}</TH><TH>{t("Amount", "المبلغ")}</TH><TH>{t("Evidence", "الإثبات")}</TH><TH>{t("Applied to", "مخصص لـ")}</TH><TH>{t("Date", "التاريخ")}</TH></tr></THead>
              <TBody>
                {payments.map((p) => (
                  <TR key={p.id}>
                    <TD className="ltr text-xs font-semibold">{p.number}</TD>
                    <TD><Link className="text-primary hover:underline" href={`/customers/${p.customerId}?tab=account`}>{p.customer.name}</Link></TD>
                    <TD>{p.kind === "PAYMENT" ? <Badge tone="success">{t("Payment", "دفعة")}</Badge> : <Badge tone="danger">{t("Refund", "استرداد")}</Badge>}</TD>
                    <TD>{lbl(METHOD, p.method, locale)}</TD>
                    <TD className="whitespace-nowrap font-semibold">{money(p.amount, locale)}</TD>
                    <TD className="text-xs">{p.evidence}{p.reference && <div className="ltr text-muted-foreground">{p.reference}</div>}</TD>
                    <TD className="text-xs">{p.allocations.map((a) => `${a.invoice.number} (${num(a.amount)})`).join(", ") || "—"}</TD>
                    <TD className="whitespace-nowrap text-xs">{date(p.receivedAt, locale)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
