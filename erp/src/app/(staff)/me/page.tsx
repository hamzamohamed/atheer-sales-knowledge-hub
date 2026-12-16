import Link from "next/link";
import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Empty, Notice, PageHeader, Stat, Table, TBody, TD, TR } from "@/components/ui";
import { ActionButton } from "@/components/action-form";
import { attendanceAction, moveTaskAction } from "@/server/ops-actions";
import { PRIORITY, TASK_STATUS, lbl, tone } from "@/lib/labels";
import { date, dateTime } from "@/lib/format";

export const metadata = { title: "My workspace" };

export default async function MePage() {
  const u = await requireStaffPage();
  const { t, locale } = await getT();
  if (!u.employeeId) return <Notice>{t("No employee profile is linked to this account.", "لا يوجد ملف موظف مرتبط بهذا الحساب.")}</Notice>;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
  const [att, tasks, customers, visits, quotes] = await Promise.all([
    db.attendance.findUnique({ where: { employeeId_date: { employeeId: u.employeeId, date: new Date(`${today}T00:00:00Z`) } } }),
    db.task.findMany({ where: { assigneeId: u.employeeId, status: { not: "DONE" } }, include: { project: true }, orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] }),
    db.customer.count({ where: { ownerId: u.employeeId } }),
    db.measurementAppointment.findMany({ where: { surveyorId: u.employeeId, status: { in: ["PAID", "DISPATCHED"] } }, include: { customer: true }, orderBy: { scheduledAt: "asc" } }),
    db.quotation.groupBy({ by: ["status"], where: { createdById: u.id }, _count: true }),
  ]);
  const time = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit" }).format(d);
  return (
    <div>
      <PageHeader
        title={t(`Welcome, ${u.name}`, `أهلًا، ${u.name}`)}
        description={t("Your tasks, visits, attendance and KPIs", "مهامك وزياراتك وحضورك ومؤشراتك")}
        actions={
          <div className="flex items-center gap-2 text-sm">
            {att ? <span className="text-muted-foreground">{t("In", "دخول")} <span className="ltr">{time(att.checkIn)}</span>{att.checkOut && <> · {t("Out", "خروج")} <span className="ltr">{time(att.checkOut)}</span></>}</span> : null}
            {!att && <ActionButton action={attendanceAction} fields={{ kind: "IN" }} label={t("Check in", "تسجيل الحضور")} variant="success" size="default" />}
            {att && !att.checkOut && <ActionButton action={attendanceAction} fields={{ kind: "OUT" }} label={t("Check out", "تسجيل الانصراف")} variant="outline" size="default" />}
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("Open tasks", "مهام مفتوحة")} value={tasks.length} />
        <Stat label={t("My customers", "عملائي")} value={customers} />
        <Stat label={t("My quotations", "عروضي")} value={quotes.reduce((a, q) => a + q._count, 0)} />
        <Stat label={t("Approved quotations", "عروض معتمدة")} value={quotes.find((q) => q.status === "APPROVED")?._count ?? 0} tone="success" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("My tasks", "مهامي")}</CardTitle></CardHeader>
          {tasks.length === 0 ? <Empty>{t("No open tasks 🎉", "لا توجد مهام مفتوحة 🎉")}</Empty> : (
            <Table><TBody>
              {tasks.map((x) => (
                <TR key={x.id}>
                  <TD>{x.title}{x.project && <div className="text-xs"><Link className="ltr text-primary hover:underline" href={`/projects/${x.project.id}`}>{x.project.code}</Link></div>}</TD>
                  <TD><Badge tone={tone(PRIORITY, x.priority)}>{lbl(PRIORITY, x.priority, locale)}</Badge></TD>
                  <TD><Badge tone={tone(TASK_STATUS, x.status)}>{lbl(TASK_STATUS, x.status, locale)}</Badge></TD>
                  <TD className="text-xs">{date(x.dueDate, locale)}</TD>
                  <TD><ActionButton action={moveTaskAction} fields={{ taskId: x.id, status: "DONE" }} label={t("Done", "تم")} variant="ghost" /></TD>
                </TR>
              ))}
            </TBody></Table>
          )}
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("My measurement visits", "زيارات القياس المسندة لي")}</CardTitle></CardHeader>
          {visits.length === 0 ? <Empty>—</Empty> : (
            <CardContent className="space-y-2 text-sm">
              {visits.map((v) => <div key={v.id} className="rounded-md border p-2"><b>{v.customer.name}</b> · {dateTime(v.scheduledAt, locale)}<div className="text-xs text-muted-foreground">{v.address}</div></div>)}
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
