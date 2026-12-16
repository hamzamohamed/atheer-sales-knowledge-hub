import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { Card, CardHeader, CardTitle, PageHeader } from "@/components/ui";
import { customerAccount } from "@/server/account";
import { AccountSummary, InvoicesTable, StatementCard } from "@/components/statement";

export const metadata = { title: "My account" };

export default async function PortalAccount() {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  const acc = await customerAccount(u.customerId);
  return (
    <div className="space-y-4">
      <PageHeader title={t("My financial account", "حسابي المالي")} description={t("Invoices, payments, deposits, refunds and statement.", "الفواتير والمدفوعات والعربون والاستردادات وكشف الحساب.")} />
      <AccountSummary acc={acc} locale={locale} />
      <Card><CardHeader><CardTitle>{t("Invoices", "الفواتير")}</CardTitle></CardHeader><InvoicesTable acc={acc} locale={locale} /></Card>
      <StatementCard acc={acc} locale={locale} />
    </div>
  );
}
