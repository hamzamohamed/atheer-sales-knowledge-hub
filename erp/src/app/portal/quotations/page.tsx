import Link from "next/link";
import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, Empty, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { QUOTE_STATUS, lbl, tone } from "@/lib/labels";
import { date, money } from "@/lib/format";

export const metadata = { title: "My quotations" };
const VISIBLE = ["SENT", "APPROVED", "REJECTED", "EXPIRED"] as const;

export default async function PortalQuotations() {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  const quotes = await db.quotation.findMany({
    where: { customerId: u.customerId, status: { in: [...VISIBLE] } },
    select: { id: true, number: true, status: true, isPreliminary: true, total: true, createdAt: true, validUntil: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <PageHeader title={t("My quotations", "عروض الأسعار")} />
      <Card>
        {quotes.length === 0 ? <Empty>{t("No quotations have been sent to you yet.", "لم يُرسل إليك أي عرض سعر بعد.")}</Empty> : (
          <Table>
            <THead><tr><TH>{t("Number", "الرقم")}</TH><TH>{t("Kind", "النوع")}</TH><TH>{t("Total incl. VAT", "الإجمالي شامل الضريبة")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Valid until", "صالح حتى")}</TH></tr></THead>
            <TBody>
              {quotes.map((q) => (
                <TR key={q.id}>
                  <TD><Link href={`/portal/quotations/${q.id}`} className="ltr font-semibold text-primary hover:underline">{q.number}</Link></TD>
                  <TD>{q.isPreliminary ? t("Preliminary estimate", "تقدير مبدئي") : t("Final", "نهائي")}</TD>
                  <TD>{money(q.total, locale)}</TD>
                  <TD><Badge tone={tone(QUOTE_STATUS, q.status)}>{lbl(QUOTE_STATUS, q.status, locale)}</Badge></TD>
                  <TD className="text-xs">{date(q.validUntil, locale)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
