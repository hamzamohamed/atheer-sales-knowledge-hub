import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Button, Card, Input, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaffPage("admin.audit");
  const { t, locale } = await getT();
  const { q = "" } = await searchParams;
  const logs = await db.auditLog.findMany({
    where: q ? { OR: [{ action: { contains: q } }, { entity: { contains: q } }, { user: { name: { contains: q, mode: "insensitive" } } }] } : {},
    include: { user: true }, orderBy: { createdAt: "desc" }, take: 300,
  });
  return (
    <div>
      <PageHeader title={t("Audit log", "سجل التدقيق")} description={t("Append-only record of logins, data changes and every financial transaction.", "سجل غير قابل للتعديل لعمليات الدخول وتغييرات البيانات وكل حركة مالية.")} />
      <form className="mb-4 flex gap-2"><Input name="q" defaultValue={q} placeholder={t("action, entity or user…", "العملية أو الكيان أو المستخدم…")} className="max-w-xs" /><Button variant="outline">{t("Search", "بحث")}</Button></form>
      <Card>
        <Table>
          <THead><tr><TH>{t("Time", "الوقت")}</TH><TH>{t("User", "المستخدم")}</TH><TH>{t("Action", "العملية")}</TH><TH>{t("Entity", "الكيان")}</TH><TH>{t("Data", "البيانات")}</TH><TH>IP</TH></tr></THead>
          <TBody>
            {logs.map((l) => (
              <TR key={l.id}>
                <TD className="whitespace-nowrap text-xs">{dateTime(l.createdAt, locale)}</TD>
                <TD className="text-xs">{l.user?.name ?? "—"}</TD>
                <TD><code className="text-xs">{l.action}</code></TD>
                <TD className="ltr text-xs">{l.entity}</TD>
                <TD className="max-w-md"><code className="ltr block truncate text-[11px] text-muted-foreground" title={JSON.stringify(l.data)}>{l.data ? JSON.stringify(l.data) : ""}</code></TD>
                <TD className="ltr text-xs">{l.ip ?? ""}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
