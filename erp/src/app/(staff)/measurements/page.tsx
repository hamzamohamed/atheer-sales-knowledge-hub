import Link from "next/link";
import { requireStaffPage, can, measurementScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Button, Card, CardHeader, CardTitle, Empty, Field, PageHeader, Select, Table, TBody, TD, TH, THead, TR, Textarea } from "@/components/ui";
import { ActionButton } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { setMeasurementStatusAction } from "@/server/sales-actions";
import { MEASUREMENT_STATUS, lbl, tone } from "@/lib/labels";
import { dateTime, money, TIME_ZONE } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Measurements" };

export default async function MeasurementsPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const u = await requireStaffPage("measurements.read");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const view = sp.view === "calendar" ? "calendar" : "list";
  const ymNow = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit" }).format(new Date());
  const ym = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : ymNow;
  const [y, m] = ym.split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1, -3));
  const monthEnd = new Date(Date.UTC(y, m, 1, -3));

  const [visits, employees] = await Promise.all([
    db.measurementAppointment.findMany({
      where: { ...measurementScope(u), ...(view === "calendar" ? { scheduledAt: { gte: monthStart, lt: monthEnd } } : {}) },
      include: { customer: true, invoice: true, surveyor: { include: { user: true } } },
      orderBy: { scheduledAt: view === "calendar" ? "asc" : "desc" }, take: 300,
    }),
    can(u, "measurements.dispatch") ? db.employee.findMany({ include: { user: true }, where: { user: { active: true } } }) : Promise.resolve([]),
  ]);

  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
  const byDay = new Map<string, typeof visits>();
  for (const v of visits) { const k = dayKey(v.scheduledAt); byDay.set(k, [...(byDay.get(k) ?? []), v]); }
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthName = new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
  const dows = locale === "ar" ? ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div>
      <PageHeader
        title={t("Site measurements", "زيارات القياس")}
        description={t("Book visits from the customer page. A visit can only be dispatched after its fee invoice is paid with evidence.", "تُحجز الزيارات من صفحة العميل. لا يمكن إرسال الفني إلا بعد سداد فاتورة الرسوم مع إثبات الدفع.")}
        actions={
          <div className="flex gap-1 rounded-md border p-0.5">
            <Link href="?view=list" className={cn("rounded px-3 py-1 text-sm", view === "list" && "bg-muted font-semibold")}>{t("List", "قائمة")}</Link>
            <Link href={`?view=calendar&month=${ym}`} className={cn("rounded px-3 py-1 text-sm", view === "calendar" && "bg-muted font-semibold")}>{t("Calendar", "تقويم")}</Link>
          </div>
        }
      />
      {view === "calendar" ? (
        <Card>
          <CardHeader>
            <CardTitle>{monthName}</CardTitle>
            <div className="flex gap-2"><Button asChild size="sm" variant="outline"><Link href={`?view=calendar&month=${prev}`}>‹</Link></Button><Button asChild size="sm" variant="outline"><Link href={`?view=calendar&month=${ymNow}`}>{t("Today", "اليوم")}</Link></Button><Button asChild size="sm" variant="outline"><Link href={`?view=calendar&month=${next}`}>›</Link></Button></div>
          </CardHeader>
          <div className="grid grid-cols-7 border-t text-xs">
            {dows.map((d) => <div key={d} className="border-b bg-muted/50 p-2 text-center font-semibold">{d}</div>)}
            {Array.from({ length: firstDow }).map((_, i) => <div key={"e" + i} className="min-h-24 border-b border-e bg-muted/20" />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const k = `${ym}-${String(i + 1).padStart(2, "0")}`;
              const items = byDay.get(k) ?? [];
              return (
                <div key={k} className={cn("min-h-24 border-b border-e p-1.5", k === dayKey(new Date()) && "bg-accent/10")}>
                  <div className="mb-1 font-semibold text-muted-foreground">{i + 1}</div>
                  {items.map((v) => (
                    <Link key={v.id} href={`/customers/${v.customerId}?tab=measurements`} className="mb-1 block truncate rounded px-1 py-0.5 hover:opacity-80">
                      <Badge tone={tone(MEASUREMENT_STATUS, v.status)} className="w-full justify-start truncate">{new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(v.scheduledAt)} {v.customer.name}</Badge>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card>
          {visits.length === 0 ? <Empty>{t("No visits", "لا توجد زيارات")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("Visit", "الزيارة")}</TH><TH>{t("When", "الموعد")}</TH><TH>{t("Customer", "العميل")}</TH><TH>{t("Address", "العنوان")}</TH><TH>{t("Surveyor", "الفني")}</TH><TH>{t("Fee", "الرسوم")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Actions", "إجراءات")}</TH></tr></THead>
              <TBody>
                {visits.map((v) => (
                  <TR key={v.id}>
                    <TD className="ltr text-xs">{v.number}</TD>
                    <TD className="whitespace-nowrap">{dateTime(v.scheduledAt, locale)}</TD>
                    <TD><Link href={`/customers/${v.customerId}?tab=measurements`} className="font-semibold text-primary hover:underline">{v.customer.name}</Link></TD>
                    <TD className="max-w-48 truncate text-xs">{v.address}</TD>
                    <TD>{v.surveyor?.user.name ?? "—"}</TD>
                    <TD className="whitespace-nowrap">{money(v.fee, locale)}<div className="text-xs text-muted-foreground">{v.invoice?.status === "PAID" ? t("paid", "مدفوعة") : t("unpaid", "غير مدفوعة")}</div></TD>
                    <TD><Badge tone={tone(MEASUREMENT_STATUS, v.status)}>{lbl(MEASUREMENT_STATUS, v.status, locale)}</Badge></TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {v.status === "PAID" && can(u, "measurements.dispatch") && (
                          <FormDialog size="sm" label={t("Dispatch", "إرسال الفني")} title={t("Dispatch surveyor", "إرسال فني القياس")} action={setMeasurementStatusAction} submitLabel={t("Dispatch", "إرسال")}>
                            <input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value="DISPATCHED" />
                            <Field label={t("Surveyor", "الفني")}><Select name="surveyorId" defaultValue={v.surveyorId ?? ""}><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.user.name}</option>)}</Select></Field>
                          </FormDialog>
                        )}
                        {v.status === "REQUESTED" && <span className="text-xs text-warning">{t("Awaiting fee payment", "بانتظار سداد الرسوم")}</span>}
                        {v.status === "DISPATCHED" && can(u, "measurements.write") && (
                          <FormDialog size="sm" variant="success" label={t("Complete", "إكمال")} title={t("Record measurement results", "تسجيل نتائج القياس")} action={setMeasurementStatusAction} submitLabel={t("Save & complete", "حفظ وإكمال")}>
                            <input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value="COMPLETED" />
                            <Field label={t("Measurements & site notes", "المقاسات وملاحظات الموقع")}><Textarea name="measurements" rows={6} required placeholder={t("Wall A: 3450 mm, ceiling 2700 mm, window at 1200 mm…", "الجدار أ: 3450 مم، السقف 2700 مم، نافذة على 1200 مم…")} /></Field>
                          </FormDialog>
                        )}
                        {["REQUESTED", "PAID", "DISPATCHED"].includes(v.status) && can(u, "measurements.write") && (
                          <ActionButton action={setMeasurementStatusAction} fields={{ id: v.id, status: "CANCELLED" }} label={t("Cancel", "إلغاء")} variant="ghost" confirm={t("Cancel this visit?", "إلغاء الزيارة؟")} />
                        )}
                      </div>
                    </TD>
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
