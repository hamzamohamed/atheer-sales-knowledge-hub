import { Badge, Card, CardContent, CardHeader, CardTitle, Empty, Stat, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { money, date } from "@/lib/format";
import { tr, type Locale } from "@/lib/i18n";
import { INVOICE_STATUS, INVOICE_TYPE, METHOD, lbl, tone } from "@/lib/labels";
import type { customerAccount } from "@/server/account";

type Account = Awaited<ReturnType<typeof customerAccount>>;

export function AccountSummary({ acc, locale }: { acc: Account; locale: Locale }) {
  const t = tr(locale);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <Stat label={t("Total invoiced", "إجمالي الفواتير")} value={money(acc.totalInvoiced, locale)} />
      <Stat label={t("Total paid", "إجمالي المدفوع")} value={money(acc.totalPaid, locale)} tone="success" />
      <Stat label={t("Deposits received", "العربون المستلم")} value={money(acc.deposits, locale)} />
      <Stat label={t("Outstanding balance", "الرصيد المستحق")} value={money(acc.outstanding, locale)} tone={acc.outstanding > 0 ? "warning" : undefined} />
      <Stat label={t("Unapplied credit", "رصيد دائن غير مستخدم")} value={money(acc.unapplied, locale)} hint={acc.totalRefunded ? `${t("Refunded", "مسترد")}: ${money(acc.totalRefunded, locale)}` : undefined} />
    </div>
  );
}

export function InvoicesTable({ acc, locale, actions }: { acc: Account; locale: Locale; actions?: (inv: Account["invoices"][number]) => React.ReactNode }) {
  const t = tr(locale);
  if (!acc.invoices.length) return <Empty>{t("No invoices yet", "لا توجد فواتير")}</Empty>;
  return (
    <Table>
      <THead><tr><TH>{t("Invoice", "الفاتورة")}</TH><TH>{t("Type", "النوع")}</TH><TH>{t("Date", "التاريخ")}</TH><TH>{t("Total", "الإجمالي")}</TH><TH>{t("Paid", "المدفوع")}</TH><TH>{t("Outstanding", "المتبقي")}</TH><TH>{t("Status", "الحالة")}</TH>{actions && <TH />}</tr></THead>
      <TBody>
        {acc.invoices.map((i) => (
          <TR key={i.id}>
            <TD><div className="font-medium ltr">{i.number}</div><div className="text-xs text-muted-foreground">{i.description}</div></TD>
            <TD>{lbl(INVOICE_TYPE, i.type, locale)}{i.project && <div className="text-xs text-muted-foreground ltr">{i.project.code}</div>}</TD>
            <TD className="whitespace-nowrap">{date(i.issueDate, locale)}</TD>
            <TD className="whitespace-nowrap">{money(i.total, locale)}{Number(i.credit) > 0 && <div className="text-xs text-muted-foreground">{t("credit", "خصم رصيد")} {money(i.credit, locale)}</div>}</TD>
            <TD className="whitespace-nowrap">{money(i.paid, locale)}</TD>
            <TD className="whitespace-nowrap font-semibold">{money(i.outstanding, locale)}</TD>
            <TD><Badge tone={tone(INVOICE_STATUS, i.status)}>{lbl(INVOICE_STATUS, i.status, locale)}</Badge></TD>
            {actions && <TD>{actions(i)}</TD>}
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

export function StatementCard({ acc, locale }: { acc: Account; locale: Locale }) {
  const t = tr(locale);
  const typeLabel = { INVOICE: t("Invoice", "فاتورة"), PAYMENT: t("Payment", "دفعة"), REFUND: t("Refund", "استرداد") };
  return (
    <Card>
      <CardHeader><CardTitle>{t("Account statement", "كشف الحساب")}</CardTitle></CardHeader>
      {acc.statement.rows.length === 0 ? <Empty>{t("No transactions", "لا توجد حركات")}</Empty> : (
        <Table>
          <THead><tr><TH>{t("Date", "التاريخ")}</TH><TH>{t("Reference", "المرجع")}</TH><TH>{t("Description", "البيان")}</TH><TH>{t("Debit", "مدين")}</TH><TH>{t("Credit", "دائن")}</TH><TH>{t("Balance", "الرصيد")}</TH></tr></THead>
          <TBody>
            {acc.statement.rows.map((r, i) => (
              <TR key={i}>
                <TD className="whitespace-nowrap">{date(r.date, locale)}</TD>
                <TD><span className="ltr">{r.ref}</span> <span className="text-xs text-muted-foreground">· {typeLabel[r.type]}</span></TD>
                <TD className="text-xs">{r.type === "PAYMENT" ? lbl(METHOD, r.description.split(" · ")[0], locale) + (r.description.includes(" · ") ? " · " + r.description.split(" · ")[1] : "") : r.description}</TD>
                <TD className="whitespace-nowrap">{r.debit ? money(r.debit, locale) : "—"}</TD>
                <TD className="whitespace-nowrap">{r.credit ? money(r.credit, locale) : "—"}</TD>
                <TD className="whitespace-nowrap font-semibold">{money(r.balance, locale)}</TD>
              </TR>
            ))}
            <TR className="bg-muted/50 font-bold">
              <TD colSpan={3}>{t("Totals", "الإجماليات")}</TD>
              <TD>{money(acc.statement.totalDebit, locale)}</TD><TD>{money(acc.statement.totalCredit, locale)}</TD><TD>{money(acc.statement.balance, locale)}</TD>
            </TR>
          </TBody>
        </Table>
      )}
      <CardContent className="text-xs text-muted-foreground">{t("Positive balance = amount due from the customer; negative = customer credit.", "الرصيد الموجب = مبلغ مستحق على العميل، والسالب = رصيد دائن للعميل.")}</CardContent>
    </Card>
  );
}
