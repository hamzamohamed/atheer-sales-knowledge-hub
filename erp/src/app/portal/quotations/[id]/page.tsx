import { notFound } from "next/navigation";
import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { Badge, Button, Card, CardContent, Notice, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { QUOTE_STATUS, lbl, tone } from "@/lib/labels";
import { money } from "@/lib/format";

export default async function PortalQuotation({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  const { id } = await params;
  // Explicit field selection: internal cost, margin and breakdown snapshots are never loaded.
  const q = await db.quotation.findFirst({
    where: { id, customerId: u.customerId, status: { in: ["SENT", "APPROVED", "REJECTED", "EXPIRED"] } },
    select: {
      id: true, number: true, status: true, isPreliminary: true, title: true, notes: true, subtotal: true, discountPct: true, discountAmount: true, vatPct: true, vatAmount: true, total: true,
      items: { select: { id: true, description: true, width: true, height: true, depth: true, quantity: true, unitPrice: true, lineTotal: true }, orderBy: { sortOrder: "asc" } },
    },
  });
  if (!q) notFound();
  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2"><span className="ltr">{q.number}</span><Badge tone={tone(QUOTE_STATUS, q.status)}>{lbl(QUOTE_STATUS, q.status, locale)}</Badge></span>}
        description={q.title ?? undefined}
        actions={<Button asChild variant="outline" size="sm"><a href={`/print/quotations/${q.id}`} target="_blank" rel="noopener">{t("Download PDF", "تنزيل PDF")}</a></Button>}
      />
      {q.isPreliminary && <Notice className="mb-4">{t("Preliminary estimate — the final price is confirmed after the site measurement.", "تقدير مبدئي — يُعتمد السعر النهائي بعد زيارة القياس.")}</Notice>}
      <Card>
        <Table>
          <THead><tr><TH>{t("Item", "البند")}</TH><TH>{t("Size (mm)", "المقاس (مم)")}</TH><TH>{t("Qty", "الكمية")}</TH><TH>{t("Unit price", "سعر الوحدة")}</TH><TH>{t("Total", "الإجمالي")}</TH></tr></THead>
          <TBody>
            {q.items.map((i) => (
              <TR key={i.id}><TD>{i.description}</TD><TD className="ltr text-xs">{i.width ? `${i.width}×${i.height}×${i.depth}` : "—"}</TD><TD>{i.quantity}</TD><TD>{money(i.unitPrice, locale)}</TD><TD className="font-semibold">{money(i.lineTotal, locale)}</TD></TR>
            ))}
          </TBody>
        </Table>
        <CardContent className="ms-auto max-w-xs space-y-1 pt-4 text-sm">
          <div className="flex justify-between"><span>{t("Subtotal", "المجموع")}</span><span>{money(q.subtotal, locale)}</span></div>
          {num(q.discountAmount) > 0 && <div className="flex justify-between"><span>{t("Discount", "الخصم")} {num(q.discountPct)}%</span><span>− {money(q.discountAmount, locale)}</span></div>}
          <div className="flex justify-between"><span>{t("VAT", "الضريبة")} {num(q.vatPct)}%</span><span>{money(q.vatAmount, locale)}</span></div>
          <div className="flex justify-between border-t pt-1 text-base font-extrabold"><span>{t("Total", "الإجمالي")}</span><span>{money(q.total, locale)}</span></div>
        </CardContent>
      </Card>
    </div>
  );
}
