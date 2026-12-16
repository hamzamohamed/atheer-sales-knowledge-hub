import Link from "next/link";
import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Button, Card, Empty, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { QUOTE_STATUS, lbl, tone } from "@/lib/labels";
import { date, money } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Quotations" };

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const u = await requireStaffPage("quotes.read");
  const { t, locale } = await getT();
  const { q = "", status = "" } = await searchParams;
  const where: Prisma.QuotationWhereInput = { customer: customerScope(u) };
  if (q) where.OR = [{ number: { contains: q, mode: "insensitive" } }, { customer: { name: { contains: q, mode: "insensitive" } } }];
  if (status in QUOTE_STATUS) where.status = status as Prisma.QuotationWhereInput["status"];
  const quotes = await db.quotation.findMany({ where, include: { customer: true, _count: { select: { items: true } } }, orderBy: { createdAt: "desc" }, take: 300 });
  const showCost = can(u, "pricing.viewCost");
  return (
    <div>
      <PageHeader title={t("Quotations", "عروض الأسعار")} actions={can(u, "pricing.calculate") && <Button asChild size="sm"><Link href="/pricing">{t("+ New from calculator", "+ جديد من الحاسبة")}</Link></Button>} />
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder={t("Number or customer…", "الرقم أو العميل…")} className="max-w-xs" />
        <Select name="status" defaultValue={status} className="w-40">
          <option value="">{t("All statuses", "كل الحالات")}</option>
          {Object.entries(QUOTE_STATUS).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}
        </Select>
        <Button type="submit" variant="outline">{t("Filter", "تصفية")}</Button>
      </form>
      <Card>
        {quotes.length === 0 ? <Empty>{t("No quotations", "لا توجد عروض")}</Empty> : (
          <Table>
            <THead><tr><TH>{t("Number", "الرقم")}</TH><TH>{t("Customer", "العميل")}</TH><TH>{t("Kind", "النوع")}</TH><TH>{t("Items", "البنود")}</TH><TH>{t("Total incl. VAT", "الإجمالي شامل الضريبة")}</TH>{showCost && <TH>{t("Margin", "الهامش")}</TH>}<TH>{t("Status", "الحالة")}</TH><TH>{t("Date", "التاريخ")}</TH></tr></THead>
            <TBody>
              {quotes.map((x) => {
                const net = Number(x.total) - Number(x.vatAmount);
                return (
                  <TR key={x.id}>
                    <TD><Link className="ltr font-semibold text-primary hover:underline" href={`/quotations/${x.id}`}>{x.number}</Link></TD>
                    <TD>{x.customer.name}</TD>
                    <TD>{x.isPreliminary ? <Badge tone="accent">{t("Preliminary", "مبدئي")}</Badge> : <Badge>{t("Final", "نهائي")}</Badge>}</TD>
                    <TD>{x._count.items}</TD>
                    <TD className="whitespace-nowrap">{money(x.total, locale)}</TD>
                    {showCost && <TD>{net ? Math.round(((net - Number(x.totalCost)) / net) * 100) : 0}%</TD>}
                    <TD><Badge tone={tone(QUOTE_STATUS, x.status)}>{lbl(QUOTE_STATUS, x.status, locale)}</Badge></TD>
                    <TD className="text-xs">{date(x.createdAt, locale)}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
