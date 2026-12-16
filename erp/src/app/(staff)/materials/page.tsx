import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { Badge, Card, Field, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { upsertMaterialAction } from "@/server/sales-actions";
import { MATERIAL_CATEGORY, UNIT, lbl, tone } from "@/lib/labels";
import { date, money } from "@/lib/format";
import type { Locale } from "@/lib/i18n";

export const metadata = { title: "Materials" };

type M = { id?: string; code?: string; name?: string; nameAr?: string; category?: string; unit?: string; sheetLength?: number | null; sheetWidth?: number | null; thickness?: unknown; price?: unknown; supplierId?: string | null };

function MaterialFields({ m, suppliers, t, locale }: { m?: M; suppliers: { id: string; name: string }[]; t: (e: string, a: string) => string; locale: Locale }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {m?.id && <input type="hidden" name="id" value={m.id} />}
      <Field label={t("Code", "الكود")}><Input name="code" dir="ltr" required defaultValue={m?.code} /></Field>
      <Field label={t("Supplier", "المورد")}><Select name="supplierId" defaultValue={m?.supplierId ?? ""}><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <Field label={t("Name (EN)", "الاسم (إنجليزي)")}><Input name="name" required defaultValue={m?.name} /></Field>
      <Field label={t("Name (AR)", "الاسم (عربي)")}><Input name="nameAr" required defaultValue={m?.nameAr} /></Field>
      <Field label={t("Category", "الفئة")}><Select name="category" defaultValue={m?.category ?? "BOARD"}>{Object.entries(MATERIAL_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select></Field>
      <Field label={t("Unit", "الوحدة")}><Select name="unit" defaultValue={m?.unit ?? "SHEET"}>{Object.entries(UNIT).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select></Field>
      <Field label={t("Sheet length (mm)", "طول اللوح (مم)")}><Input type="number" name="sheetLength" defaultValue={m?.sheetLength ?? ""} /></Field>
      <Field label={t("Sheet width (mm)", "عرض اللوح (مم)")}><Input type="number" name="sheetWidth" defaultValue={m?.sheetWidth ?? ""} /></Field>
      <Field label={t("Thickness (mm)", "السماكة (مم)")}><Input type="number" step="0.1" name="thickness" defaultValue={m?.thickness ? String(m.thickness) : ""} /></Field>
      <Field label={t("Price per unit (SAR, excl. VAT)", "سعر الوحدة (ر.س قبل الضريبة)")} hint={t("Changes are recorded in price history; approved quotations are not affected.", "يُسجَّل التغيير في سجل الأسعار، ولا يتأثر أي عرض معتمد.")}><Input type="number" step="0.01" min={0} name="price" required defaultValue={m?.price ? String(m.price) : ""} /></Field>
    </div>
  );
}

export default async function MaterialsPage() {
  const u = await requireStaffPage("materials.read");
  const { t, locale } = await getT();
  const [materials, suppliers] = await Promise.all([
    db.material.findMany({ include: { supplier: true, priceHistory: { orderBy: { effectiveFrom: "desc" }, take: 5 } }, orderBy: [{ category: "asc" }, { code: "asc" }] }),
    db.supplier.findMany({ orderBy: { name: "asc" } }),
  ]);
  const manage = can(u, "materials.manage");
  return (
    <div>
      <PageHeader
        title={t("Material library", "مكتبة الخامات")}
        description={t("Prices feed the calculator. Every change is kept in price history.", "الأسعار تغذي الحاسبة، وكل تغيير محفوظ في سجل الأسعار.")}
        actions={manage && <FormDialog label={t("+ Material", "+ خامة")} title={t("New material", "خامة جديدة")} action={upsertMaterialAction} submitLabel={t("Save", "حفظ")} wide><MaterialFields suppliers={suppliers} t={t} locale={locale} /></FormDialog>}
      />
      <Card>
        <Table>
          <THead><tr><TH>{t("Code", "الكود")}</TH><TH>{t("Material", "الخامة")}</TH><TH>{t("Category", "الفئة")}</TH><TH>{t("Spec", "المواصفات")}</TH><TH>{t("Price", "السعر")}</TH><TH>{t("Price history", "سجل الأسعار")}</TH><TH>{t("Supplier", "المورد")}</TH>{manage && <TH />}</tr></THead>
          <TBody>
            {materials.map((m) => (
              <TR key={m.id}>
                <TD className="ltr text-xs font-semibold">{m.code}</TD>
                <TD>{locale === "ar" ? m.nameAr : m.name}</TD>
                <TD><Badge tone={tone(MATERIAL_CATEGORY, m.category)}>{lbl(MATERIAL_CATEGORY, m.category, locale)}</Badge></TD>
                <TD className="ltr text-xs">{m.sheetLength ? `${m.sheetLength}×${m.sheetWidth}` : ""}{m.thickness ? ` · ${num(m.thickness)}mm` : ""}</TD>
                <TD className="whitespace-nowrap font-semibold">{money(m.price, locale)} / {lbl(UNIT, m.unit, locale)}</TD>
                <TD className="text-xs text-muted-foreground">{m.priceHistory.map((h) => `${num(h.price)} (${date(h.effectiveFrom, locale)})`).join(" ← ")}</TD>
                <TD className="text-xs">{m.supplier?.name ?? "—"}</TD>
                {manage && <TD><FormDialog variant="ghost" label={t("Edit", "تعديل")} title={m.code} action={upsertMaterialAction} submitLabel={t("Save", "حفظ")} wide><MaterialFields m={m} suppliers={suppliers} t={t} locale={locale} /></FormDialog></TD>}
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
