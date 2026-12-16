import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { Card, CardContent, CardHeader, CardTitle, Field, Input, PageHeader, Select } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { updateSettingsAction } from "@/server/ops-actions";
import { getBusinessSettings, getPricingSettings } from "@/lib/server-utils";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaffPage("admin.settings");
  const { t } = await getT();
  const [p, b] = await Promise.all([getPricingSettings(), getBusinessSettings()]);
  const n = (name: string, label: string, v: number, step = "0.01") => <Field label={label}><Input type="number" step={step} min={0} name={name} defaultValue={v} required /></Field>;
  const yn = (name: string, label: string, v: boolean) => <Field label={label}><Select name={name} defaultValue={String(v)}><option value="true">{t("Yes", "نعم")}</option><option value="false">{t("No", "لا")}</option></Select></Field>;
  return (
    <div>
      <PageHeader title={t("System settings", "إعدادات النظام")} description={t("Changes apply to new calculations only. Saved and approved quotations keep their snapshot prices. Every change is audited.", "التغييرات تنطبق على الحسابات الجديدة فقط، والعروض المحفوظة والمعتمدة تحتفظ بأسعارها. كل تغيير يُسجَّل في سجل التدقيق.")} />
      <ActionForm action={updateSettingsAction} submitLabel={t("Save settings", "حفظ الإعدادات")}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>{t("Pricing engine", "محرك التسعير")}</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {n("vatPct", t("VAT %", "ضريبة القيمة المضافة %"), p.vatPct)}
              {n("wastePct", t("Board waste %", "هالك الألواح %"), p.wastePct)}
              {n("edgeWastePct", t("Edge banding waste %", "هالك شريط الحافة %"), p.edgeWastePct)}
              <Field label={t("Board costing", "احتساب الألواح")}><Select name="boardCostMode" defaultValue={p.boardCostMode}><option value="FULL_SHEETS">{t("Full sheets (round up)", "ألواح كاملة (تقريب لأعلى)")}</option><option value="AREA">{t("Proportional area", "حسب المساحة")}</option></Select></Field>
              {n("cuttingCostPerSheet", t("Cutting cost / sheet (SAR)", "تكلفة القص / لوح (ر.س)"), p.cuttingCostPerSheet)}
              {n("edgeBandingLaborPerMeter", t("Edge banding labour / m", "أجر تركيب الحافة / م"), p.edgeBandingLaborPerMeter)}
              {n("laborRatePerHour", t("Manufacturing labour / hour", "أجر التصنيع / ساعة"), p.laborRatePerHour)}
              {n("installRatePerHour", t("Installation / hour", "أجر التركيب / ساعة"), p.installRatePerHour)}
              {n("overheadPct", t("Overhead %", "المصاريف العامة %"), p.overheadPct)}
              <Field label={t("Profit method", "طريقة الربح")}><Select name="pricingMode" defaultValue={p.pricingMode}><option value="MARKUP">{t("Markup on cost", "نسبة إضافة على التكلفة")}</option><option value="MARGIN">{t("Margin on price", "هامش من سعر البيع")}</option></Select></Field>
              {n("profitPct", t("Profit %", "نسبة الربح %"), p.profitPct)}
              {n("maxDiscountPct", t("Max discount without approval %", "أقصى خصم دون اعتماد %"), p.maxDiscountPct)}
              {n("transportFee", t("Default transport fee (SAR)", "رسوم النقل الافتراضية (ر.س)"), p.transportFee)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("Business rules", "قواعد العمل")}</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {n("measurementFee", t("Measurement fee (SAR)", "رسوم القياس (ر.س)"), b.measurementFee)}
              {yn("measurementFeeIncludesVat", t("Fee includes VAT?", "الرسوم شاملة الضريبة؟"), b.measurementFeeIncludesVat)}
              {n("depositPct", t("Initial project payment %", "الدفعة الأولى للمشروع %"), b.depositPct)}
              <Field label={t("Measurement fee policy", "سياسة رسوم القياس")}><Select name="measurementFeePolicy" defaultValue={b.measurementFeePolicy}><option value="CREDIT_AGAINST_DEPOSIT">{t("Credited against the project deposit", "تُخصم من عربون المشروع")}</option><option value="NON_REFUNDABLE">{t("Non-refundable, not credited", "غير مستردة ولا تُخصم")}</option></Select></Field>
              {n("quoteValidityDays", t("Quotation validity (days)", "صلاحية العرض (أيام)"), b.quoteValidityDays, "1")}
              {yn("finalQuoteRequiresMeasurement", t("Final quote requires completed measurement?", "العرض النهائي يتطلب قياسًا مكتملًا؟"), b.finalQuoteRequiresMeasurement)}
            </CardContent>
          </Card>
        </div>
      </ActionForm>
    </div>
  );
}
