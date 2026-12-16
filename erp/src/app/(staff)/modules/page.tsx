import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { Badge, Card, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { MODULES } from "@/lib/nav";

export const metadata = { title: "Module status" };

export default async function ModulesPage() {
  await requireStaffPage();
  const { t, locale } = await getT();
  const counts = { live: 0, partial: 0, planned: 0 };
  for (const m of MODULES) counts[m.status]++;
  const label = { live: t("Live", "يعمل"), partial: t("Partial", "جزئي"), planned: t("Planned", "مخطط") };
  const toneOf = { live: "success", partial: "warning", planned: "default" } as const;
  return (
    <div>
      <PageHeader title={t("Module status", "حالة الوحدات")} description={t(`Honest implementation status of the 28 specified modules: ${counts.live} live, ${counts.partial} partial, ${counts.planned} planned.`, `الحالة الفعلية للوحدات الـ28 المطلوبة: ${counts.live} تعمل، ${counts.partial} جزئية، ${counts.planned} مخططة.`)} />
      <Card>
        <Table>
          <THead><tr><TH>#</TH><TH>{t("Module", "الوحدة")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Details", "التفاصيل")}</TH></tr></THead>
          <TBody>
            {MODULES.map((m) => (
              <TR key={m.n}><TD>{m.n}</TD><TD className="font-semibold">{m[locale]}</TD><TD><Badge tone={toneOf[m.status]}>{label[m.status]}</Badge></TD><TD className="text-sm text-muted-foreground">{m.detail[locale]}</TD></TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
