import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Empty, Field, Input, Notice, PageHeader, Select, Table, TBody, TD, TH, THead, TR, Textarea } from "@/components/ui";
import { ActionButton, ActionForm } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { addServiceLineAction, convertToProjectAction, removeQuotationItemAction, setQuotationStatusAction, updateQuotationTermsAction } from "@/server/sales-actions";
import { QUOTE_STATUS, lbl, tone } from "@/lib/labels";
import { date, dateTime, money } from "@/lib/format";
import { getPricingSettings } from "@/lib/server-utils";

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaffPage("quotes.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const q = await db.quotation.findFirst({
    where: { id, customer: customerScope(u) },
    include: { customer: { include: { measurements: { where: { status: "COMPLETED" } } } }, items: { orderBy: { sortOrder: "asc" } }, project: true },
  });
  if (!q) notFound();
  const ps = await getPricingSettings();
  const showCost = can(u, "pricing.viewCost");
  const editable = ["DRAFT", "PRELIMINARY"].includes(q.status) && can(u, "quotes.write");
  const net = num(q.subtotal) - num(q.discountAmount);
  const profit = net - num(q.totalCost);
  const sid = { quotationId: q.id };

  return (
    <div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2"><span className="ltr">{q.number}</span> <Badge tone={tone(QUOTE_STATUS, q.status)}>{lbl(QUOTE_STATUS, q.status, locale)}</Badge> {q.isPreliminary ? <Badge tone="accent">{t("Preliminary estimate", "تقدير مبدئي")}</Badge> : <Badge tone="primary">{t("Final quotation", "عرض نهائي")}</Badge>}</span>}
        description={<Link href={`/customers/${q.customerId}?tab=quotations`} className="hover:underline">{q.customer.name} · {q.customer.code}</Link>}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <Button asChild variant="outline" size="sm"><a href={`/print/quotations/${q.id}`} target="_blank" rel="noopener">{t("Print / PDF", "طباعة / PDF")}</a></Button>
            {editable && <Button asChild variant="outline" size="sm"><Link href={`/pricing?customerId=${q.customerId}&quotationId=${q.id}`}>{t("+ Calculated item", "+ بند محسوب")}</Link></Button>}
            {can(u, "quotes.write") && ["DRAFT", "PRELIMINARY"].includes(q.status) && <ActionButton action={setQuotationStatusAction} fields={{ ...sid, status: "SENT" }} label={t("Mark as sent", "تحديد كمرسل")} variant="default" />}
            {can(u, "quotes.approve") && q.status === "SENT" && <ActionButton action={setQuotationStatusAction} fields={{ ...sid, status: "APPROVED" }} label={t("Approve (customer accepted)", "اعتماد (وافق العميل)")} variant="success" confirm={t("Approve? Prices will be locked permanently.", "اعتماد؟ سيتم تجميد الأسعار نهائيًا.")} />}
            {can(u, "quotes.write") && q.status === "SENT" && <ActionButton action={setQuotationStatusAction} fields={{ ...sid, status: "REJECTED" }} label={t("Rejected", "مرفوض")} variant="ghost" />}
            {can(u, "quotes.write") && ["SENT", "REJECTED", "EXPIRED"].includes(q.status) && <ActionButton action={setQuotationStatusAction} fields={{ ...sid, status: "DRAFT" }} label={t("Back to draft", "إرجاع لمسودة")} variant="ghost" />}
            {q.status === "APPROVED" && !q.project && can(u, "projects.write") && can(u, "finance.invoice") && (
              <ActionForm action={convertToProjectAction} submitLabel={t("Convert to project + deposit invoice", "تحويل إلى مشروع + فاتورة العربون")} redirectTo="/projects/:projectId" className="[&>div]:mt-0">
                <input type="hidden" name="quotationId" value={q.id} />
              </ActionForm>
            )}
            {q.project && <Button asChild size="sm"><Link href={`/projects/${q.project.id}`}>{t("Open project", "فتح المشروع")} {q.project.code}</Link></Button>}
          </div>
        }
      />

      {q.status === "APPROVED" && <Notice tone="success" className="mb-4">{t(`Approved ${q.approvedAt ? dateTime(q.approvedAt, locale) : ""}. Line prices are a frozen snapshot — later material price changes do not affect this quotation.`, `معتمد ${q.approvedAt ? dateTime(q.approvedAt, locale) : ""}. أسعار البنود لقطة مجمّدة — تغيّر أسعار الخامات لاحقًا لا يؤثر على هذا العرض.`)}</Notice>}
      {q.isPreliminary && q.customer.measurements.length === 0 && <Notice className="mb-4">{t("Preliminary estimate: no completed site measurement yet. It cannot be approved until it is marked final after measurement.", "تقدير مبدئي: لا توجد زيارة قياس مكتملة بعد. لا يمكن اعتماده حتى يُحدَّد كعرض نهائي بعد القياس.")}</Notice>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t("Items", "البنود")}</CardTitle>
            {editable && (
              <FormDialog variant="outline" label={t("+ Service line", "+ بند خدمة")} title={t("Add service line (transport, design, etc.)", "إضافة بند خدمة (نقل، تصميم…)")} action={addServiceLineAction} submitLabel={t("Add", "إضافة")}>
                <input type="hidden" name="quotationId" value={q.id} />
                <Field label={t("Description", "الوصف")}><Input name="description" required defaultValue={t("Transport & delivery", "النقل والتوصيل")} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("Price (SAR, excl. VAT)", "السعر (ر.س قبل الضريبة)")}><Input type="number" step="0.01" name="amount" required defaultValue={ps.transportFee} /></Field>
                  {showCost && <Field label={t("Internal cost", "التكلفة الداخلية")}><Input type="number" step="0.01" name="cost" defaultValue={0} /></Field>}
                </div>
              </FormDialog>
            )}
          </CardHeader>
          {q.items.length === 0 ? <Empty>{t("No items. Use the pricing calculator to add calculated items.", "لا توجد بنود. استخدم حاسبة التسعير لإضافة بنود محسوبة.")}</Empty> : (
            <Table>
              <THead><tr><TH>#</TH><TH>{t("Description", "الوصف")}</TH><TH>{t("Size W×H×D", "المقاس ع×ط×ع")}</TH><TH>{t("Qty", "الكمية")}</TH><TH>{t("Unit price", "سعر الوحدة")}</TH><TH>{t("Total", "الإجمالي")}</TH>{showCost && <TH>{t("Unit cost", "تكلفة الوحدة")}</TH>}{editable && <TH />}</tr></THead>
              <TBody>
                {q.items.map((it, i) => (
                  <TR key={it.id}>
                    <TD>{i + 1}</TD>
                    <TD>{it.description}{it.templateId && <div className="text-xs text-muted-foreground">{t("Estimate from template", "تقدير من القالب")}</div>}</TD>
                    <TD className="ltr text-xs">{it.width ? `${it.width}×${it.height}×${it.depth}` : "—"}</TD>
                    <TD>{it.quantity}</TD>
                    <TD className="whitespace-nowrap">{money(it.unitPrice, locale)}</TD>
                    <TD className="whitespace-nowrap font-semibold">{money(it.lineTotal, locale)}</TD>
                    {showCost && <TD className="whitespace-nowrap text-muted-foreground">{money(it.unitCost, locale)}</TD>}
                    {editable && <TD><ActionButton action={removeQuotationItemAction} fields={{ itemId: it.id }} label="✕" variant="ghost" confirm={t("Remove item?", "حذف البند؟")} /></TD>}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>{t("Totals", "الإجماليات")}</CardTitle></CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <Row k={t("Subtotal", "المجموع")} v={money(q.subtotal, locale)} />
                <Row k={t(`Discount (${num(q.discountPct)}%)`, `الخصم (${num(q.discountPct)}%)`)} v={"− " + money(q.discountAmount, locale)} />
                <Row k={t(`VAT ${num(q.vatPct)}%`, `ضريبة القيمة المضافة ${num(q.vatPct)}%`)} v={money(q.vatAmount, locale)} />
                <div className="border-t pt-2"><Row k={<b>{t("Total", "الإجمالي")}</b>} v={<b className="text-lg">{money(q.total, locale)}</b>} /></div>
                {showCost && (
                  <div className="mt-3 rounded-md bg-muted/60 p-2 text-xs">
                    <Row k={t("Internal cost", "التكلفة الداخلية")} v={money(q.totalCost, locale)} />
                    <Row k={t("Gross profit", "إجمالي الربح")} v={`${money(profit, locale)} (${net ? Math.round((profit / net) * 100) : 0}%)`} />
                  </div>
                )}
                <Row k={t("Valid until", "صالح حتى")} v={date(q.validUntil, locale)} />
              </dl>
            </CardContent>
          </Card>
          {editable && (
            <Card>
              <CardHeader><CardTitle>{t("Terms", "الشروط")}</CardTitle></CardHeader>
              <CardContent>
                <ActionForm action={updateQuotationTermsAction} submitLabel={t("Save terms", "حفظ الشروط")} className="space-y-3">
                  <input type="hidden" name="quotationId" value={q.id} />
                  <Field label={t("Title", "العنوان")}><Input name="title" defaultValue={q.title ?? ""} /></Field>
                  <Field label={t("Kind", "النوع")}>
                    <Select name="isPreliminary" defaultValue={String(q.isPreliminary)}>
                      <option value="true">{t("Preliminary estimate (before measurement)", "تقدير مبدئي (قبل القياس)")}</option>
                      <option value="false">{t("Final quotation (after measurement)", "عرض نهائي (بعد القياس)")}</option>
                    </Select>
                  </Field>
                  <Field label={t("Discount %", "نسبة الخصم %")} hint={t(`Above ${ps.maxDiscountPct}% requires discount-approval permission at approval time.`, `أكثر من ${ps.maxDiscountPct}% يتطلب صلاحية اعتماد الخصم عند الاعتماد.`)}><Input type="number" step="0.01" min={0} max={100} name="discountPct" defaultValue={num(q.discountPct)} /></Field>
                  <Field label={t("Notes / terms", "ملاحظات / شروط")}><Textarea name="notes" rows={3} defaultValue={q.notes ?? ""} /></Field>
                </ActionForm>
              </CardContent>
            </Card>
          )}
          {!editable && q.notes && <Card><CardContent className="pt-4 text-sm whitespace-pre-line">{q.notes}</CardContent></Card>}
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="tabular">{v}</dd></div>;
}
