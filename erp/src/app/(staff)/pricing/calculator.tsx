"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Notice, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { addCalculatedItemAction, calculateAction } from "@/server/sales-actions";
import type { SafeBreakdown } from "@/server/pricing-service";
import type { TemplateRules } from "@/lib/pricing/template-schema";
import { money, number } from "@/lib/format";
import { tr, type Locale } from "@/lib/i18n";

export type CalcTemplate = {
  id: string; code: string; name: string; nameAr: string; category: string;
  params: TemplateRules["params"]; slots: TemplateRules["slots"]; limits: TemplateRules["limits"];
};
type Mat = { code: string; name: string; nameAr: string; category: string };

export function Calculator({
  locale, templates, materials, customers, drafts, canQuote, canViewCost, initialCustomerId, initialQuotationId,
}: {
  locale: Locale; templates: CalcTemplate[]; materials: Mat[];
  customers: { id: string; name: string; code: string }[];
  drafts: { id: string; number: string; customerId: string }[];
  canQuote: boolean; canViewCost: boolean; initialCustomerId?: string; initialQuotationId?: string;
}) {
  const t = tr(locale);
  const router = useRouter();
  const [templateId, setTemplateId] = React.useState(templates[0]?.id ?? "");
  const tpl = templates.find((x) => x.id === templateId);
  const [dims, setDims] = React.useState({ width: 600, height: 720, depth: 560, quantity: 1 });
  const [params, setParams] = React.useState<Record<string, number>>(() => (tpl ? defaultsFor(tpl).params : {}));
  const [slots, setSlots] = React.useState<Record<string, string>>(() => (tpl ? defaultsFor(tpl).slots : {}));
  const [result, setResult] = React.useState<SafeBreakdown | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const [customerId, setCustomerId] = React.useState(initialCustomerId ?? "");
  const [quotationId, setQuotationId] = React.useState(initialQuotationId ?? "");
  const [description, setDescription] = React.useState("");

  const selectTemplate = (id: string) => {
    const next = templates.find((x) => x.id === id);
    setTemplateId(id);
    setResult(null);
    if (!next) return;
    setParams(defaultsFor(next).params);
    setSlots(defaultsFor(next).slots);
    const L = next.limits;
    const clamp = (v: number, min?: number, max?: number) => (min && v < min ? min : max && v > max ? max : v);
    setDims((d) => ({ ...d, width: clamp(d.width, L.minW, L.maxW), height: clamp(d.height, L.minH, L.maxH), depth: clamp(d.depth, L.minD, L.maxD) }));
  };

  const payload = () => ({ templateId, ...dims, params, slotMaterials: slots });

  const calculate = () =>
    start(async () => {
      const r = await calculateAction(payload());
      if (r.ok) { setResult(r.data!); setError(null); } else { setError(r.error); setResult(null); }
    });

  const addToQuote = () =>
    start(async () => {
      const r = await addCalculatedItemAction({ ...payload(), customerId: customerId || undefined, quotationId: quotationId || undefined, description: description || undefined });
      if (r.ok) router.push(`/quotations/${r.data!.quotationId}`);
      else setError(r.error);
    });

  const custDrafts = drafts.filter((d) => !customerId || d.customerId === customerId);
  const num = (v: string) => (v === "" ? 0 : Number(v));

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_1fr]">
      <Card>
        <CardHeader><CardTitle>{t("1. Product & dimensions", "1. المنتج والمقاسات")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label={t("Product template", "قالب المنتج")}>
            <Select value={templateId} onChange={(e) => selectTemplate(e.target.value)}>
              {templates.map((x) => <option key={x.id} value={x.id}>{locale === "ar" ? x.nameAr : x.name} ({x.code})</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {([["width", t("Width (mm)", "العرض (مم)")], ["height", t("Height (mm)", "الارتفاع (مم)")], ["depth", t("Depth (mm)", "العمق (مم)")], ["quantity", t("Quantity", "الكمية")]] as const).map(([k, label]) => (
              <Field key={k} label={label}>
                <Input type="number" min={1} dir="ltr" value={dims[k]} onChange={(e) => setDims({ ...dims, [k]: num(e.target.value) })} />
              </Field>
            ))}
          </div>
          {tpl && tpl.params.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {tpl.params.map((p) => (
                <Field key={p.key} label={locale === "ar" ? p.labelAr : p.label}>
                  <Input type="number" dir="ltr" min={p.min} max={p.max} value={params[p.key] ?? p.default} onChange={(e) => setParams({ ...params, [p.key]: num(e.target.value) })} />
                </Field>
              ))}
            </div>
          )}
          {tpl && (
            <div className="space-y-3 border-t pt-3">
              <p className="text-sm font-bold">{t("2. Materials", "2. الخامات")}</p>
              {tpl.slots.map((s) => (
                <Field key={s.key} label={locale === "ar" ? s.labelAr : s.label}>
                  <Select value={slots[s.key] ?? s.defaultMaterialCode} onChange={(e) => setSlots({ ...slots, [s.key]: e.target.value })}>
                    {materials.filter((m) => m.category === s.category).map((m) => <option key={m.code} value={m.code}>{locale === "ar" ? m.nameAr : m.name} ({m.code})</option>)}
                  </Select>
                </Field>
              ))}
            </div>
          )}
          <Button className="w-full" onClick={calculate} disabled={pending || !templateId}>{pending ? "…" : t("Calculate price", "احسب السعر")}</Button>
          {error && <Notice tone="danger">{error}</Notice>}
        </CardContent>
      </Card>

      <div className="space-y-4">
        {!result ? (
          <Card><CardContent className="py-16 text-center text-sm text-muted-foreground">{t("Enter dimensions and press Calculate.", "أدخل المقاسات ثم اضغط احسب السعر.")}</CardContent></Card>
        ) : (
          <>
            <Notice tone="info">{t("ESTIMATE — based on template rules. The verified cutting list is produced after final design and site measurement.", "تقدير — مبني على قواعد القالب. قائمة القص المعتمدة تُعدّ بعد التصميم النهائي وزيارة القياس.")}</Notice>
            {result.warnings.length > 0 && <Notice>{result.warnings.join(" · ")}</Notice>}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi label={t("Unit price (excl. VAT)", "سعر الوحدة (قبل الضريبة)")} value={money(result.pricing.unitPrice, locale)} strong />
              <Kpi label={t("Line total (excl. VAT)", "إجمالي البند (قبل الضريبة)")} value={money(result.pricing.lineTotal, locale)} strong />
              {result.costs && "profit" in result.pricing && (
                <>
                  <Kpi label={t("Unit cost", "تكلفة الوحدة")} value={money(result.costs.unit, locale)} />
                  <Kpi label={t(`Profit (${result.pricing.mode} ${result.pricing.profitPct}%)`, `الربح (${result.pricing.mode === "MARKUP" ? "نسبة إضافة" : "هامش"} ${result.pricing.profitPct}%)`)} value={money(result.pricing.profit, locale)} />
                </>
              )}
            </div>

            {result.costs && (
              <Card>
                <CardHeader><CardTitle>{t("Cost breakdown (per unit)", "تفصيل التكلفة (للوحدة)")}</CardTitle><Badge tone="danger">{t("Internal", "داخلي")}</Badge></CardHeader>
                <Table>
                  <TBody>
                    {([
                      [t("Boards", "الألواح"), result.costs.boards],
                      [t("Edge banding", "شريط الحافة"), result.costs.edges],
                      [t("Hardware & accessories", "الإكسسوارات"), result.costs.hardware],
                      [t("Cutting", "القص"), result.costs.cutting],
                      [t("Edge banding labour", "أجور تركيب الحافة"), result.costs.edgeLabor],
                      [t(`Manufacturing labour (${result.costs.laborHours} h)`, `أجور التصنيع (${result.costs.laborHours} ساعة)`), result.costs.labor],
                      [t(`Installation (${result.costs.installHours} h)`, `التركيب (${result.costs.installHours} ساعة)`), result.costs.installation],
                      [t("Direct cost", "التكلفة المباشرة"), result.costs.direct],
                      [t("Overhead", "المصاريف العامة"), result.costs.overhead],
                      [t("Total cost (all units)", "إجمالي التكلفة (كل الوحدات)"), result.costs.total],
                    ] as const).map(([k, v], i) => (
                      <TR key={i} className={i >= 7 ? "font-semibold" : ""}><TD>{k}</TD><TD className="text-end">{money(v, locale)}</TD></TR>
                    ))}
                  </TBody>
                </Table>
                <CardContent className="text-xs text-muted-foreground">{t("Material costs cover the full quantity (sheets are aggregated); labour figures are per the template formulas.", "تكاليف الخامات تغطي الكمية كاملة (الألواح مجمّعة)، والأجور حسب معادلات القالب.")}</CardContent>
              </Card>
            )}

            <Card>
              <CardHeader><CardTitle>{t("Material take-off (estimate)", "حصر الخامات (تقديري)")}</CardTitle></CardHeader>
              <Table>
                <THead><tr><TH>{t("Material", "الخامة")}</TH><TH>{t("Net", "صافي")}</TH><TH>{t("With waste", "مع الهالك")}</TH><TH>{t("Sheets", "ألواح")}</TH>{result.costs && <TH>{t("Cost", "التكلفة")}</TH>}</tr></THead>
                <TBody>
                  {result.boards.map((b) => (
                    <TR key={b.materialCode}><TD>{locale === "ar" ? b.nameAr : b.name}</TD><TD className="ltr">{number(b.netAreaM2, locale, 3)} m²</TD><TD className="ltr">{number(b.grossAreaM2, locale, 3)} m²</TD><TD>{b.sheets ?? "—"}</TD>{"cost" in b && <TD>{money(b.cost as number, locale)}</TD>}</TR>
                  ))}
                  {result.edges.map((e) => (
                    <TR key={e.materialCode}><TD>{locale === "ar" ? e.nameAr : e.name}</TD><TD className="ltr">{number(e.netMeters, locale, 2)} m</TD><TD className="ltr">{number(e.grossMeters, locale, 2)} m</TD><TD>—</TD>{"cost" in e && <TD>{money(e.cost as number, locale)}</TD>}</TR>
                  ))}
                  {result.hardware.map((h, i) => (
                    <TR key={i}><TD>{locale === "ar" ? h.nameAr : h.name} <span className="text-xs text-muted-foreground">({h.materialCode})</span></TD><TD colSpan={3}>× {h.qty}</TD>{"cost" in h && <TD>{money(h.cost as number, locale)}</TD>}</TR>
                  ))}
                </TBody>
              </Table>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t("Panels per unit", "القطع للوحدة الواحدة")}</CardTitle></CardHeader>
              <Table>
                <THead><tr><TH>{t("Panel", "القطعة")}</TH><TH>{t("Qty", "العدد")}</TH><TH>{t("L × W (mm)", "الطول × العرض (مم)")}</TH><TH>{t("Material", "الخامة")}</TH><TH>{t("Edge (m)", "الحافة (م)")}</TH></tr></THead>
                <TBody>
                  {result.panels.map((p, i) => (
                    <TR key={i} className={p.fitsSheet ? "" : "text-destructive"}><TD>{locale === "ar" ? p.nameAr : p.name}</TD><TD>{p.qtyPerUnit}</TD><TD className="ltr">{p.length} × {p.width}</TD><TD className="ltr text-xs">{p.materialCode}</TD><TD>{number(p.edgeMetersPerUnit, locale, 2)}</TD></TR>
                  ))}
                </TBody>
              </Table>
            </Card>

            {canQuote && (
              <Card>
                <CardHeader><CardTitle>{t("3. Save to customer quotation", "3. الحفظ في عرض سعر العميل")}</CardTitle></CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-3">
                  <Field label={t("Customer", "العميل")}>
                    <Select value={customerId} onChange={(e) => { setCustomerId(e.target.value); setQuotationId(""); }}>
                      <option value="">—</option>
                      {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                    </Select>
                  </Field>
                  <Field label={t("Quotation", "عرض السعر")}>
                    <Select value={quotationId} onChange={(e) => setQuotationId(e.target.value)}>
                      <option value="">{t("Create a new draft", "إنشاء مسودة جديدة")}</option>
                      {custDrafts.map((d) => <option key={d.id} value={d.id}>{d.number}</option>)}
                    </Select>
                  </Field>
                  <Field label={t("Line description", "وصف البند")}><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tpl ? (locale === "ar" ? tpl.nameAr : tpl.name) : ""} /></Field>
                  <div className="md:col-span-3 flex justify-end">
                    <Button onClick={addToQuote} disabled={pending || (!customerId && !quotationId)}>{t("Add to quotation", "إضافة إلى عرض السعر")}</Button>
                  </div>
                  {!canViewCost && <p className="md:col-span-3 text-xs text-muted-foreground">{t("Internal costs are hidden for your role.", "التكاليف الداخلية مخفية حسب صلاحياتك.")}</p>}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function defaultsFor(t: CalcTemplate) {
  return {
    params: Object.fromEntries(t.params.map((p) => [p.key, p.default])) as Record<string, number>,
    slots: Object.fromEntries(t.slots.map((s) => [s.key, s.defaultMaterialCode])) as Record<string, string>,
  };
}

function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={strong ? "mt-1 text-lg font-extrabold text-primary" : "mt-1 text-base font-bold"}>{value}</p>
    </Card>
  );
}
