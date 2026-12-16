import Link from "next/link";
import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Empty, PageHeader, Stat } from "@/components/ui";
import { customerAccount } from "@/server/account";
import { MEASUREMENT_STATUS, PROJECT_STATUS, lbl, tone } from "@/lib/labels";
import { date, dateTime, money } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Customer portal" };
const FLOW = ["AWAITING_DEPOSIT", "DESIGN", "READY_FOR_MANUFACTURING", "MANUFACTURING", "DELIVERY", "INSTALLATION", "COMPLETED"];

export default async function PortalHome() {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  // Strict isolation: every query is filtered by the session's customerId only.
  const [acc, projects, visits] = await Promise.all([
    customerAccount(u.customerId),
    db.project.findMany({ where: { customerId: u.customerId }, select: { id: true, code: true, name: true, status: true, dueDate: true, installationDate: true, contractValue: true }, orderBy: { createdAt: "desc" } }),
    db.measurementAppointment.findMany({ where: { customerId: u.customerId }, select: { id: true, number: true, scheduledAt: true, status: true, address: true }, orderBy: { scheduledAt: "desc" } }),
  ]);
  return (
    <div>
      <PageHeader title={t(`Welcome, ${u.name}`, `أهلًا بك، ${u.name}`)} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label={t("Outstanding balance", "المبلغ المستحق")} value={money(acc.outstanding, locale)} tone={acc.outstanding > 0 ? "warning" : undefined} />
        <Stat label={t("Total paid", "إجمالي المدفوع")} value={money(acc.totalPaid, locale)} tone="success" />
        <Stat label={t("Active projects", "المشاريع")} value={projects.length} />
      </div>
      <Card className="mb-4">
        <CardHeader><CardTitle>{t("My projects", "مشاريعي")}</CardTitle></CardHeader>
        {projects.length === 0 ? <Empty>{t("No projects yet", "لا توجد مشاريع بعد")}</Empty> : (
          <CardContent className="space-y-4">
            {projects.map((p) => {
              const idx = FLOW.indexOf(p.status);
              return (
                <div key={p.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><b>{p.name}</b><Badge tone={tone(PROJECT_STATUS, p.status)}>{lbl(PROJECT_STATUS, p.status, locale)}</Badge></div>
                  <div className="mt-3 flex gap-1">{FLOW.map((s, i) => <div key={s} title={lbl(PROJECT_STATUS, s, locale)} className={cn("h-2 flex-1 rounded-full", i <= idx && p.status !== "CANCELLED" ? "bg-accent" : "bg-muted")} />)}</div>
                  <p className="mt-2 text-xs text-muted-foreground">{t("Contract", "قيمة العقد")}: {money(p.contractValue, locale)} · {t("Delivery", "التسليم")}: {date(p.dueDate, locale)} · {t("Installation", "التركيب")}: {date(p.installationDate, locale)}</p>
                </div>
              );
            })}
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("Measurement visits", "زيارات القياس")}</CardTitle></CardHeader>
        {visits.length === 0 ? <Empty>—</Empty> : (
          <CardContent className="space-y-2 text-sm">
            {visits.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
                <span>{dateTime(v.scheduledAt, locale)} · {v.address}</span>
                <Badge tone={tone(MEASUREMENT_STATUS, v.status)}>{lbl(MEASUREMENT_STATUS, v.status, locale)}</Badge>
              </div>
            ))}
            {visits.some((v) => v.status === "REQUESTED") && <p className="text-xs text-warning">{t("Visits are scheduled once the measurement fee is paid.", "يتم تأكيد الزيارة بعد سداد رسوم القياس.")} <Link href="/portal/account" className="underline">{t("View invoices", "عرض الفواتير")}</Link></p>}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
