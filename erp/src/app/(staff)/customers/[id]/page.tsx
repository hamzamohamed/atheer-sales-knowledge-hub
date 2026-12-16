import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Empty, Field, Input, Notice, PageHeader, Select, Table, TBody, TD, TH, THead, TR, Textarea } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { ActionButton } from "@/components/action-form";
import { AccountSummary, InvoicesTable, StatementCard } from "@/components/statement";
import { customerAccount } from "@/server/account";
import { bookMeasurementAction, createPortalLoginAction, deleteCustomerAction, resetPortalPasswordAction, updateCustomerAction } from "@/server/sales-actions";
import { createInvoiceAction, recordPaymentAction, recordRefundAction, voidInvoiceAction } from "@/server/ops-actions";
import { CUSTOMER_STATUS, MEASUREMENT_STATUS, METHOD, PROJECT_STATUS, QUOTE_STATUS, lbl, tone } from "@/lib/labels";
import { date, dateTime, money, toRiyadhInput } from "@/lib/format";
import { getBusinessSettings } from "@/lib/server-utils";
import { CustomerFields } from "../customer-fields";
import { cn } from "@/lib/cn";

const tomorrowInput = () => toRiyadhInput(new Date(Date.now() + 86400_000));
const TABS = ["overview", "quotations", "measurements", "account", "projects"] as const;

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const u = await requireStaffPage("customers.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const tabParam = (await searchParams).tab;
  const tab = (TABS as readonly string[]).includes(tabParam ?? "") ? (tabParam as (typeof TABS)[number]) : "overview";
  const c = await db.customer.findFirst({
    where: { id, ...customerScope(u) },
    include: {
      owner: { include: { user: true } }, login: { select: { email: true, lastLoginAt: true } },
      quotations: { orderBy: { createdAt: "desc" } },
      measurements: { orderBy: { scheduledAt: "desc" }, include: { invoice: true, surveyor: { include: { user: true } } } },
      projects: { orderBy: { createdAt: "desc" } },
      _count: { select: { invoices: true, payments: true } },
    },
  });
  if (!c) notFound();
  // Permanent deletion is only offered for leads/prospects with no business history (enforced again on the server).
  const deletable = can(u, "customers.delete") && (c.status === "LEAD" || c.status === "PROSPECT") && !c.login
    && c.quotations.length + c.measurements.length + c.projects.length + c._count.invoices + c._count.payments === 0;
  const showFinance = can(u, "finance.read");
  const [acc, employees, bs] = await Promise.all([
    showFinance ? customerAccount(c.id) : Promise.resolve(null),
    db.employee.findMany({ include: { user: true }, where: { user: { active: true } } }),
    getBusinessSettings(),
  ]);
  const owners = can(u, "customers.readAll") ? employees.map((e) => ({ id: e.id, name: e.user.name })) : undefined;
  const methodOptions = Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>);
  const openInvoices = acc?.invoices.filter((i) => i.outstanding > 0) ?? [];
  const tabLabel: Record<(typeof TABS)[number], string> = {
    overview: t("Overview", "نظرة عامة"), quotations: t("Quotations", "عروض الأسعار"), measurements: t("Measurements", "زيارات القياس"),
    account: t("Financial account", "الحساب المالي"), projects: t("Projects", "المشاريع"),
  };

  return (
    <div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2">{c.name} <Badge tone={tone(CUSTOMER_STATUS, c.status)}>{lbl(CUSTOMER_STATUS, c.status, locale)}</Badge></span>}
        description={<span className="ltr">{c.code} · {c.phone}</span>}
        actions={
          <div className="flex flex-wrap gap-2">
            {can(u, "pricing.calculate") && <Button asChild size="sm" variant="outline"><Link href={`/pricing?customerId=${c.id}`}>{t("Price an item", "تسعير بند")}</Link></Button>}
            {can(u, "measurements.write") && (
              <FormDialog label={t("Book measurement", "حجز زيارة قياس")} title={t("Book site measurement", "حجز زيارة قياس")} description={t(`A measurement-fee invoice (${bs.measurementFee} SAR) is issued automatically. The visit cannot be dispatched until it is paid.`, `تصدر فاتورة رسوم القياس (${bs.measurementFee} ر.س) تلقائيًا، ولا يمكن إرسال الفني قبل سدادها.`)} action={bookMeasurementAction} submitLabel={t("Book & issue invoice", "حجز وإصدار الفاتورة")}>
                <input type="hidden" name="customerId" value={c.id} />
                <Field label={t("Date & time (Riyadh)", "الموعد (توقيت الرياض)")}><Input type="datetime-local" name="scheduledAt" required defaultValue={tomorrowInput()} /></Field>
                <Field label={t("Address", "العنوان")}><Input name="address" required defaultValue={[c.city, c.address].filter(Boolean).join(" — ")} /></Field>
                <Field label={t("Surveyor", "فني القياس")}>
                  <Select name="surveyorId"><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.user.name} — {e.jobTitleAr ?? e.jobTitle}</option>)}</Select>
                </Field>
                <Field label={t("Fee (SAR, VAT incl.)", "الرسوم (ر.س شاملة الضريبة)")}><Input type="number" step="0.01" min="0" name="fee" defaultValue={bs.measurementFee} /></Field>
                <Field label={t("Notes", "ملاحظات")}><Textarea name="notes" rows={2} /></Field>
              </FormDialog>
            )}
            {deletable && (
              <FormDialog
                variant="destructive"
                submitVariant="destructive"
                redirectTo="/customers"
                label={t("Delete", "حذف")}
                title={t("Delete customer permanently?", "حذف العميل نهائيًا؟")}
                description={t(`"${c.name}" (${c.code}) will be permanently removed from the system. This cannot be undone.`, `سيُحذف «${c.name}» (${c.code}) من النظام نهائيًا، ولا يمكن التراجع عن ذلك.`)}
                action={deleteCustomerAction}
                submitLabel={t("Delete permanently", "حذف نهائي")}
              >
                <input type="hidden" name="id" value={c.id} />
                <label className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <input type="checkbox" name="confirm" value="yes" required className="mt-1" />
                  <span>{t("I confirm I want to delete this customer permanently.", "أؤكد أنني أريد حذف هذا العميل نهائيًا.")}</span>
                </label>
              </FormDialog>
            )}
          </div>
        }
      />

      <nav className="mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.filter((k) => k !== "account" || showFinance).map((k) => (
          <Link key={k} href={`?tab=${k}`} className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold", tab === k ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{tabLabel[k]}</Link>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t("Customer profile", "بيانات العميل")}</CardTitle>
              {can(u, "customers.write") && (
                <FormDialog label={t("Edit", "تعديل")} variant="outline" title={t("Edit customer", "تعديل العميل")} action={updateCustomerAction} submitLabel={t("Save", "حفظ")} wide>
                  <input type="hidden" name="id" value={c.id} />
                  <CustomerFields locale={locale} c={c} owners={owners} />
                </FormDialog>
              )}
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  [t("Mobile", "الجوال"), <span key="p" className="ltr">{c.phone}</span>],
                  [t("Email", "البريد"), c.email ?? "—"],
                  [t("City", "المدينة"), c.city ?? "—"],
                  [t("Address", "العنوان"), c.address ?? "—"],
                  [t("Lead source", "المصدر"), c.source ?? "—"],
                  [t("Account owner", "المسؤول"), c.owner?.user.name ?? "—"],
                  [t("Registered", "تاريخ التسجيل"), date(c.createdAt, locale)],
                  [t("Notes", "ملاحظات"), c.notes ?? "—"],
                ].map(([k, v], i) => (
                  <div key={i}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("Customer portal", "بوابة العميل")}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {c.login ? (
                <>
                  <p>{t("Login", "حساب الدخول")}: <span className="ltr font-semibold">{c.login.email}</span></p>
                  <p className="text-muted-foreground">{t("Last login", "آخر دخول")}: {c.login.lastLoginAt ? dateTime(c.login.lastLoginAt, locale) : "—"}</p>
                  {can(u, "customers.portalAccess") && (
                    <FormDialog variant="outline" label={t("Reset portal password", "إعادة تعيين كلمة مرور البوابة")} title={t("Reset portal password", "إعادة تعيين كلمة مرور البوابة")} description={t("The customer is signed out and must choose a new password at next sign-in.", "سيتم تسجيل خروج العميل، وسيُطلب منه اختيار كلمة مرور جديدة عند الدخول.")} action={resetPortalPasswordAction} submitLabel={t("Reset", "تعيين")}>
                      <input type="hidden" name="customerId" value={c.id} />
                      <Field label={t("Temporary password", "كلمة مرور مؤقتة")} hint={t("10+ characters with letters and numbers.", "10 أحرف على الأقل بحروف وأرقام.")}><Input name="password" type="text" dir="ltr" required minLength={10} autoComplete="off" /></Field>
                    </FormDialog>
                  )}
                </>
              ) : (
                <>
                  <p className="text-muted-foreground">{t("No portal login yet.", "لا يوجد حساب دخول للبوابة بعد.")}</p>
                  {can(u, "customers.portalAccess") && (
                    <FormDialog label={t("Create portal login", "إنشاء حساب البوابة")} title={t("Customer portal login", "حساب بوابة العميل")} description={t("The customer will only see their own quotations, invoices, statement and projects — never internal costs.", "سيرى العميل عروضه وفواتيره وكشف حسابه ومشاريعه فقط — دون أي تكاليف داخلية.")} action={createPortalLoginAction} submitLabel={t("Create", "إنشاء")}>
                      <input type="hidden" name="customerId" value={c.id} />
                      <Field label={t("Email", "البريد الإلكتروني")}><Input name="email" type="email" dir="ltr" required defaultValue={c.email ?? ""} /></Field>
                      <Field label={t("Temporary password", "كلمة مرور مؤقتة")} hint={t("10+ characters with letters and numbers. The customer must change it at first sign-in.", "10 أحرف على الأقل بحروف وأرقام. سيُطلب من العميل تغييرها عند أول دخول.")}><Input name="password" type="text" dir="ltr" required minLength={10} autoComplete="off" /></Field>
                    </FormDialog>
                  )}
                </>
              )}
              {acc && (
                <div className="rounded-md bg-muted/60 p-3">
                  <p className="text-xs text-muted-foreground">{t("Outstanding balance", "الرصيد المستحق")}</p>
                  <p className="text-xl font-extrabold">{money(acc.outstanding, locale)}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "quotations" && (
        <Card>
          <CardHeader><CardTitle>{tabLabel.quotations}</CardTitle>{can(u, "pricing.calculate") && <Button asChild size="sm"><Link href={`/pricing?customerId=${c.id}`}>{t("+ New quotation", "+ عرض سعر جديد")}</Link></Button>}</CardHeader>
          {c.quotations.length === 0 ? <Empty>{t("No quotations yet", "لا توجد عروض أسعار")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("Number", "الرقم")}</TH><TH>{t("Kind", "النوع")}</TH><TH>{t("Total", "الإجمالي")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Date", "التاريخ")}</TH></tr></THead>
              <TBody>
                {c.quotations.map((q) => (
                  <TR key={q.id}>
                    <TD><Link href={`/quotations/${q.id}`} className="ltr font-semibold text-primary hover:underline">{q.number}</Link></TD>
                    <TD>{q.isPreliminary ? <Badge tone="accent">{t("Preliminary estimate", "تقدير مبدئي")}</Badge> : <Badge tone="primary">{t("Final", "نهائي")}</Badge>}</TD>
                    <TD>{money(q.total, locale)}</TD>
                    <TD><Badge tone={tone(QUOTE_STATUS, q.status)}>{lbl(QUOTE_STATUS, q.status, locale)}</Badge></TD>
                    <TD className="text-xs">{date(q.createdAt, locale)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      {tab === "measurements" && (
        <Card>
          <CardHeader><CardTitle>{tabLabel.measurements}</CardTitle></CardHeader>
          {c.measurements.length === 0 ? <Empty>{t("No measurement visits", "لا توجد زيارات قياس")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("Visit", "الزيارة")}</TH><TH>{t("When", "الموعد")}</TH><TH>{t("Surveyor", "الفني")}</TH><TH>{t("Fee invoice", "فاتورة الرسوم")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Result", "النتيجة")}</TH></tr></THead>
              <TBody>
                {c.measurements.map((m) => (
                  <TR key={m.id}>
                    <TD className="ltr">{m.number}</TD>
                    <TD className="whitespace-nowrap">{dateTime(m.scheduledAt, locale)}</TD>
                    <TD>{m.surveyor?.user.name ?? "—"}</TD>
                    <TD className="whitespace-nowrap"><span className="ltr">{m.invoice?.number}</span> · {money(m.fee, locale)}{m.settledInProjectId && <div className="text-xs text-success">{t("settled in project", "سُوّيت في مشروع")}</div>}</TD>
                    <TD><Badge tone={tone(MEASUREMENT_STATUS, m.status)}>{lbl(MEASUREMENT_STATUS, m.status, locale)}</Badge></TD>
                    <TD className="max-w-xs text-xs">{(m.measurements as { notes?: string } | null)?.notes ?? "—"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      {tab === "account" && acc && (
        <div className="space-y-4">
          <AccountSummary acc={acc} locale={locale} />
          <div className="flex flex-wrap gap-2">
            {can(u, "finance.payment") && (
              <FormDialog label={t("Record payment", "تسجيل دفعة")} title={t("Record customer payment", "تسجيل دفعة من العميل")} description={t("Payment evidence is mandatory. The amount is applied to the selected invoice first, then oldest open invoices; any remainder stays as customer credit.", "إثبات الدفع إلزامي. يُخصم المبلغ من الفاتورة المختارة أولًا ثم الأقدم، والباقي يبقى رصيدًا دائنًا للعميل.")} action={recordPaymentAction} submitLabel={t("Record payment", "تسجيل الدفعة")}>
                <input type="hidden" name="customerId" value={c.id} />
                <Field label={t("Apply to invoice", "تخصيص لفاتورة")}>
                  <Select name="invoiceId"><option value="">{t("Oldest open invoices first", "الأقدم أولًا")}</option>{openInvoices.map((i) => <option key={i.id} value={i.id}>{i.number} — {money(i.outstanding, locale)}</option>)}</Select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("Amount (SAR)", "المبلغ (ر.س)")}><Input type="number" name="amount" step="0.01" min="0.01" required defaultValue={openInvoices[0]?.outstanding ?? ""} /></Field>
                  <Field label={t("Method", "طريقة الدفع")}><Select name="method" defaultValue="BANK_TRANSFER">{methodOptions}</Select></Field>
                </div>
                <Field label={t("Payment evidence (receipt no. / transfer ref.)", "إثبات الدفع (رقم الإيصال / مرجع التحويل)")}><Input name="evidence" required minLength={3} /></Field>
                <Field label={t("Bank reference", "المرجع البنكي")}><Input name="reference" dir="ltr" /></Field>
                <Field label={t("Note", "ملاحظة")}><Input name="note" /></Field>
              </FormDialog>
            )}
            {can(u, "finance.payment") && acc.unapplied > 0 && (
              <FormDialog variant="outline" label={t("Refund credit", "استرداد رصيد")} title={t("Refund customer credit", "استرداد رصيد العميل")} description={t(`Available credit: ${acc.unapplied} SAR`, `الرصيد المتاح: ${acc.unapplied} ر.س`)} action={recordRefundAction} submitLabel={t("Record refund", "تسجيل الاسترداد")}>
                <input type="hidden" name="customerId" value={c.id} />
                <Field label={t("Amount (SAR)", "المبلغ (ر.س)")}><Input type="number" name="amount" step="0.01" min="0.01" max={acc.unapplied} required /></Field>
                <Field label={t("Method", "الطريقة")}><Select name="method" defaultValue="BANK_TRANSFER">{methodOptions}</Select></Field>
                <Field label={t("Evidence", "الإثبات")}><Input name="evidence" required minLength={3} /></Field>
                <Field label={t("Reason", "السبب")}><Input name="note" /></Field>
              </FormDialog>
            )}
            {can(u, "finance.invoice") && (
              <FormDialog variant="outline" label={t("New invoice", "فاتورة جديدة")} title={t("Issue invoice", "إصدار فاتورة")} action={createInvoiceAction} submitLabel={t("Issue", "إصدار")}>
                <input type="hidden" name="customerId" value={c.id} />
                <Field label={t("Project", "المشروع")}><Select name="projectId"><option value="">—</option>{c.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</Select></Field>
                <Field label={t("Type", "النوع")}><Select name="type"><option value="PROGRESS">{t("Progress", "دفعة مرحلية")}</option><option value="FINAL">{t("Final", "نهائية")}</option><option value="OTHER">{t("Other", "أخرى")}</option></Select></Field>
                <Field label={t("Description", "البيان")}><Input name="description" required minLength={3} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("Amount (SAR)", "المبلغ (ر.س)")}><Input type="number" name="amount" step="0.01" min="0.01" required /></Field>
                  <Field label={t("Amount includes VAT?", "المبلغ شامل الضريبة؟")}><Select name="vatInclusive" defaultValue="true"><option value="true">{t("Yes", "نعم")}</option><option value="false">{t("No (add VAT)", "لا (تُضاف الضريبة)")}</option></Select></Field>
                </div>
              </FormDialog>
            )}
          </div>
          <Card>
            <CardHeader><CardTitle>{t("Invoices", "الفواتير")}</CardTitle></CardHeader>
            <InvoicesTable acc={acc} locale={locale} actions={can(u, "finance.invoice") ? (i) => i.status !== "VOID" && i.paid === 0 ? <ActionButton action={voidInvoiceAction} fields={{ invoiceId: i.id }} label={t("Void", "إلغاء")} variant="ghost" confirm={t("Void this invoice?", "إلغاء هذه الفاتورة؟")} /> : null : undefined} />
          </Card>
          <StatementCard acc={acc} locale={locale} />
        </div>
      )}

      {tab === "projects" && (
        <Card>
          <CardHeader><CardTitle>{tabLabel.projects}</CardTitle></CardHeader>
          {c.projects.length === 0 ? <Empty>{t("No projects yet. Approve a final quotation and convert it to a project.", "لا توجد مشاريع. اعتمد عرض سعر نهائي ثم حوّله إلى مشروع.")}</Empty> : (
            <Table>
              <THead><tr><TH>{t("Code", "الكود")}</TH><TH>{t("Name", "الاسم")}</TH><TH>{t("Contract", "قيمة العقد")}</TH><TH>{t("Stage", "المرحلة")}</TH></tr></THead>
              <TBody>
                {c.projects.map((p) => (
                  <TR key={p.id}>
                    <TD><Link className="ltr font-semibold text-primary hover:underline" href={`/projects/${p.id}`}>{p.code}</Link></TD>
                    <TD>{p.name}</TD><TD>{money(p.contractValue, locale)}</TD>
                    <TD><Badge tone={tone(PROJECT_STATUS, p.status)}>{lbl(PROJECT_STATUS, p.status, locale)}</Badge></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}
      {!showFinance && tab === "account" && <Notice>{t("You do not have access to financial data.", "ليست لديك صلاحية الاطلاع على البيانات المالية.")}</Notice>}
    </div>
  );
}
