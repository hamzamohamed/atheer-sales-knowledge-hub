import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { saveTemplateAction } from "@/server/sales-actions";
import type { TemplateRules } from "@/lib/pricing/template-schema";

export const metadata = { title: "Product templates" };

export default async function TemplatesPage() {
  const u = await requireStaffPage("pricing.calculate");
  const { t, locale } = await getT();
  const templates = await db.productTemplate.findMany({ orderBy: { code: "asc" } });
  const manage = can(u, "templates.manage");
  const fields = (x?: (typeof templates)[number]) => (
    <>
      {x && <input type="hidden" name="id" value={x.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Code", "الكود")}><Input name="code" dir="ltr" required defaultValue={x?.code} /></Field>
        <Field label={t("Category", "الفئة")}><Input name="category" required defaultValue={x?.category ?? "KITCHEN"} /></Field>
        <Field label={t("Name (EN)", "الاسم (إنجليزي)")}><Input name="name" required defaultValue={x?.name} /></Field>
        <Field label={t("Name (AR)", "الاسم (عربي)")}><Input name="nameAr" required defaultValue={x?.nameAr} /></Field>
      </div>
      <Field label={t("Rules (JSON) — validated on save", "القواعد (JSON) — يتم التحقق عند الحفظ")} hint={t("Variables: W, H, D (mm), params and earlier variables. Functions: ceil floor round abs min max if.", "المتغيرات: W و H و D (مم) والمعاملات والمتغيرات السابقة. الدوال: ceil floor round abs min max if.")}>
        <Textarea name="rules" rows={18} dir="ltr" className="font-mono text-xs" required defaultValue={x ? JSON.stringify(x.rules, null, 2) : JSON.stringify({ params: [], variables: [], slots: [{ key: "BODY", label: "Body", labelAr: "الهيكل", category: "BOARD", defaultMaterialCode: "MLM-18-WHT" }, { key: "EDGE", label: "Edge", labelAr: "الحافة", category: "EDGE_BANDING", defaultMaterialCode: "EDG-1-WHT" }], panels: [{ name: "Side", nameAr: "جانب", slot: "BODY", qty: "2", length: "H", width: "D", edgeLong: 1, edgeShort: 0 }], hardware: [], laborHours: "1", installHours: "0.5", limits: {} }, null, 2)} />
      </Field>
    </>
  );
  return (
    <div>
      <PageHeader
        title={t("Product templates", "قوالب المنتجات")}
        description={t("Parametric rules that turn dimensions into panels, edge banding, hardware and labour. Expressions are evaluated by a safe parser (no code execution).", "قواعد بارامترية تحوّل المقاسات إلى قطع وشريط حافة وإكسسوارات وأجور. تُقيَّم المعادلات بمحلل آمن دون تنفيذ أكواد.")}
        actions={manage && <FormDialog label={t("+ Template", "+ قالب")} title={t("New template", "قالب جديد")} action={saveTemplateAction} submitLabel={t("Validate & save", "تحقق واحفظ")} wide>{fields()}</FormDialog>}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {templates.map((x) => {
          const r = x.rules as unknown as TemplateRules;
          return (
            <Card key={x.id}>
              <CardHeader><CardTitle>{locale === "ar" ? x.nameAr : x.name}</CardTitle><Badge className="ltr">{x.code}</Badge></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-muted-foreground">{x.category}</p>
                <p>{t("Panels", "القطع")}: {r.panels?.length ?? 0} · {t("Hardware", "الإكسسوارات")}: {r.hardware?.length ?? 0} · {t("Params", "المعاملات")}: {r.params?.length ?? 0}</p>
                <p className="ltr text-xs text-muted-foreground">labor = {r.laborHours} h · install = {r.installHours} h</p>
                <div className="flex flex-wrap gap-1">{r.slots?.map((s) => <Badge key={s.key} tone="primary">{locale === "ar" ? s.labelAr : s.label}</Badge>)}</div>
                {manage && <div className="pt-2"><FormDialog variant="outline" label={t("Edit rules", "تعديل القواعد")} title={x.code} action={saveTemplateAction} submitLabel={t("Validate & save", "تحقق واحفظ")} wide>{fields(x)}</FormDialog></div>}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
