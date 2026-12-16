import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Calculator, type CalcTemplate } from "./calculator";
import type { TemplateRules } from "@/lib/pricing/template-schema";

export const metadata = { title: "Pricing calculator" };

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ customerId?: string; quotationId?: string }> }) {
  const u = await requireStaffPage("pricing.calculate");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const [templates, materials, customers, drafts] = await Promise.all([
    db.productTemplate.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    db.material.findMany({ where: { active: true }, orderBy: { code: "asc" }, select: { code: true, name: true, nameAr: true, category: true } }),
    can(u, "quotes.write") ? db.customer.findMany({ where: customerScope(u), select: { id: true, name: true, code: true }, orderBy: { name: "asc" }, take: 500 }) : Promise.resolve([]),
    can(u, "quotes.write") ? db.quotation.findMany({ where: { status: "DRAFT", customer: customerScope(u) }, select: { id: true, number: true, customerId: true }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const tpl: CalcTemplate[] = templates.map((x) => {
    const r = x.rules as unknown as TemplateRules;
    return { id: x.id, code: x.code, name: x.name, nameAr: x.nameAr, category: x.category, params: r.params ?? [], slots: r.slots, limits: r.limits ?? {} };
  });
  return (
    <div>
      <PageHeader
        title={t("Pricing calculator", "حاسبة التسعير")}
        description={t("Deterministic engine — every number comes from the material library, templates and approved settings. No AI-generated prices.", "محرك حسابي ثابت — كل رقم مصدره مكتبة الخامات والقوالب والإعدادات المعتمدة. لا أسعار مولّدة بالذكاء الاصطناعي.")}
      />
      <Calculator
        locale={locale}
        templates={tpl}
        materials={materials}
        customers={customers}
        drafts={drafts}
        canQuote={can(u, "quotes.write")}
        canViewCost={can(u, "pricing.viewCost")}
        initialCustomerId={sp.customerId}
        initialQuotationId={sp.quotationId}
      />
    </div>
  );
}
