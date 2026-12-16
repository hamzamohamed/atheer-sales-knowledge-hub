import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Empty, PageHeader, Stat, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { BarSeries, Donut } from "@/components/charts";
import { money, dateTime, TIME_ZONE } from "@/lib/format";
import { lbl, tone, MEASUREMENT_STATUS, PROJECT_STATUS, QUOTE_STATUS } from "@/lib/labels";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const u = await requireStaffPage();
  if (!can(u, "dashboard.view")) redirect("/me");
  const { t, locale } = await getT();
  const showFinance = can(u, "finance.read");
  const showCost = can(u, "pricing.viewCost");

  const since = new Date();
  since.setMonth(since.getMonth() - 5, 1);
  since.setHours(0, 0, 0, 0);

  const [customers, leads, quotesByStatus, projectsByStatus, openInvoices, payments, upcoming, approvedQuotes, recent] = await Promise.all([
    db.customer.count(),
    db.customer.count({ where: { status: { in: ["LEAD", "PROSPECT"] } } }),
    db.quotation.groupBy({ by: ["status"], _count: true, _sum: { total: true } }),
    db.project.groupBy({ by: ["status"], _count: true }),
    showFinance ? db.invoice.findMany({ where: { status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, include: { allocations: true } }) : Promise.resolve([]),
    showFinance ? db.payment.findMany({ where: { receivedAt: { gte: since } } }) : Promise.resolve([]),
    db.measurementAppointment.findMany({ where: { scheduledAt: { gte: new Date() }, status: { in: ["REQUESTED", "PAID", "DISPATCHED"] } }, include: { customer: true }, orderBy: { scheduledAt: "asc" }, take: 6 }),
    db.quotation.findMany({ where: { status: "APPROVED" }, select: { total: true, totalCost: true, vatAmount: true } }),
    can(u, "admin.audit") ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: true } }) : Promise.resolve([]),
  ]);

  const receivables = openInvoices.reduce((a, i) => a + num(i.total) - i.allocations.reduce((s, x) => s + num(x.amount), 0), 0);
  const overdue = openInvoices.filter((i) => i.dueDate && i.dueDate < new Date()).length;
  const pipeline = quotesByStatus.filter((q) => ["DRAFT", "SENT"].includes(q.status)).reduce((a, q) => a + num(q._sum.total), 0);
  const won = approvedQuotes.reduce((a, q) => a + num(q.total), 0);
  const wonNet = approvedQuotes.reduce((a, q) => a + num(q.total) - num(q.vatAmount), 0);
  const wonCost = approvedQuotes.reduce((a, q) => a + num(q.totalCost), 0);

  const monthFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en", { month: "short", timeZone: TIME_ZONE });
  const months: { key: string; name: string; collected: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(since);
    d.setMonth(since.getMonth() + i);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, name: monthFmt.format(d), collected: 0 });
  }
  for (const p of payments) {
    const m = months.find((x) => x.key === `${p.receivedAt.getFullYear()}-${p.receivedAt.getMonth()}`);
    if (m) m.collected += p.kind === "PAYMENT" ? num(p.amount) : -num(p.amount);
  }

  return (
    <div>
      <PageHeader title={t("Executive dashboard", "لوحة الإدارة التنفيذية")} description={t("Live figures from the database", "أرقام مباشرة من قاعدة البيانات")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Customers", "العملاء")} value={customers} hint={`${leads} ${t("leads / prospects", "محتمل / مهتم")}`} />
        <Stat label={t("Open pipeline (quotes)", "عروض مفتوحة")} value={money(pipeline, locale)} />
        <Stat label={t("Approved contract value", "قيمة العروض المعتمدة")} value={money(won, locale)} featured hint={showCost ? `${t("Gross margin", "هامش الربح")}: ${wonNet ? Math.round(((wonNet - wonCost) / wonNet) * 100) : 0}%` : undefined} tone="success" />
        {showFinance ? (
          <Stat label={t("Receivables", "المستحقات")} value={money(receivables, locale)} hint={`${overdue} ${t("overdue invoices", "فواتير متأخرة")}`} tone={overdue ? "danger" : undefined} />
        ) : (
          <Stat label={t("Active projects", "مشاريع نشطة")} value={projectsByStatus.filter((p) => !["COMPLETED", "CANCELLED"].includes(p.status)).reduce((a, p) => a + p._count, 0)} />
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {showFinance && (
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>{t("Cash collected — last 6 months (SAR)", "التحصيل — آخر 6 أشهر (ر.س)")}</CardTitle></CardHeader>
            <CardContent><BarSeries data={months} dataKey="collected" nameKey="name" money /></CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle>{t("Quotations by status", "عروض الأسعار حسب الحالة")}</CardTitle></CardHeader>
          <CardContent><Donut data={quotesByStatus.map((q) => ({ name: lbl(QUOTE_STATUS, q.status, locale), value: q._count }))} /></CardContent>
        </Card>
        <Card className={showFinance ? "lg:col-span-1" : "lg:col-span-2"}>
          <CardHeader><CardTitle>{t("Projects by stage", "المشاريع حسب المرحلة")}</CardTitle></CardHeader>
          <CardContent><BarSeries data={projectsByStatus.map((p) => ({ name: lbl(PROJECT_STATUS, p.status, locale), count: p._count }))} dataKey="count" nameKey="name" color="#5fd3b5" /></CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("Upcoming measurement visits", "زيارات القياس القادمة")}</CardTitle>
            <Link href="/measurements" className="text-xs text-accent hover:underline">{t("All visits", "كل الزيارات")}</Link>
          </CardHeader>
          {upcoming.length === 0 ? <Empty>{t("No upcoming visits", "لا توجد زيارات قادمة")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("When", "الموعد")}</TH><TH>{t("Customer", "العميل")}</TH><TH>{t("Status", "الحالة")}</TH></tr></THead>
              <TBody>
                {upcoming.map((m) => (
                  <TR key={m.id}><TD className="whitespace-nowrap">{dateTime(m.scheduledAt, locale)}</TD><TD>{m.customer.name}</TD><TD><Badge tone={tone(MEASUREMENT_STATUS, m.status)}>{lbl(MEASUREMENT_STATUS, m.status, locale)}</Badge></TD></TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      </div>

      {recent.length > 0 && (
        <Card className="mt-4">
          <CardHeader><CardTitle>{t("Recent activity", "آخر العمليات")}</CardTitle><Link href="/audit" className="text-xs text-accent hover:underline">{t("Audit log", "سجل التدقيق")}</Link></CardHeader>
          <Table>
            <TBody>
              {recent.map((r) => (
                <TR key={r.id}><TD className="whitespace-nowrap text-xs text-muted-foreground">{dateTime(r.createdAt, locale)}</TD><TD>{r.user?.name ?? "—"}</TD><TD><code className="text-xs">{r.action}</code></TD></TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
