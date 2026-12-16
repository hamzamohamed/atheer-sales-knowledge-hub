import Link from "next/link";
import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Button, Card, Empty, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { createCustomerAction } from "@/server/sales-actions";
import { CUSTOMER_STATUS, lbl, tone } from "@/lib/labels";
import { date } from "@/lib/format";
import { CustomerFields } from "./customer-fields";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const u = await requireStaffPage("customers.read");
  const { t, locale } = await getT();
  const { q = "", status = "" } = await searchParams;
  const where: Prisma.CustomerWhereInput = { ...customerScope(u) };
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { code: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }];
  if (status && status in CUSTOMER_STATUS) where.status = status as Prisma.CustomerWhereInput["status"];
  const [customers, owners] = await Promise.all([
    db.customer.findMany({ where, include: { owner: { include: { user: true } }, _count: { select: { quotations: true, projects: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    can(u, "customers.readAll") ? db.employee.findMany({ include: { user: true }, where: { user: { active: true } } }) : Promise.resolve(null),
  ]);
  return (
    <div>
      <PageHeader
        title={t("Customers", "العملاء")}
        description={can(u, "customers.readAll") ? t("All customers", "جميع العملاء") : t("Customers assigned to you", "العملاء المسندون إليك")}
        actions={can(u, "customers.write") && (
          <FormDialog label={t("+ New customer", "+ عميل جديد")} title={t("Register customer", "تسجيل عميل")} action={createCustomerAction} submitLabel={t("Save", "حفظ")} wide redirectTo="/customers/:id">
            <CustomerFields locale={locale} owners={owners?.map((o) => ({ id: o.id, name: o.user.name }))} />
          </FormDialog>
        )}
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder={t("Search name, mobile, code…", "ابحث بالاسم أو الجوال أو الكود…")} className="max-w-xs" />
        <Select name="status" defaultValue={status} className="w-40">
          <option value="">{t("All statuses", "كل الحالات")}</option>
          {Object.entries(CUSTOMER_STATUS).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}
        </Select>
        <Button type="submit" variant="outline">{t("Filter", "تصفية")}</Button>
      </form>
      <Card>
        {customers.length === 0 ? <Empty>{t("No customers found", "لا يوجد عملاء")}</Empty> : (
          <Table>
            <THead><tr><TH>{t("Code", "الكود")}</TH><TH>{t("Name", "الاسم")}</TH><TH>{t("Mobile", "الجوال")}</TH><TH>{t("City", "المدينة")}</TH><TH>{t("Owner", "المسؤول")}</TH><TH>{t("Quotes / projects", "عروض / مشاريع")}</TH><TH>{t("Status", "الحالة")}</TH><TH>{t("Created", "أُضيف")}</TH></tr></THead>
            <TBody>
              {customers.map((c) => (
                <TR key={c.id}>
                  <TD className="ltr text-xs">{c.code}</TD>
                  <TD><Link className="font-semibold text-primary hover:underline" href={`/customers/${c.id}`}>{c.name}</Link></TD>
                  <TD className="ltr">{c.phone}</TD>
                  <TD>{c.city ?? "—"}</TD>
                  <TD>{c.owner?.user.name ?? "—"}</TD>
                  <TD>{c._count.quotations} / {c._count.projects}</TD>
                  <TD><Badge tone={tone(CUSTOMER_STATUS, c.status)}>{lbl(CUSTOMER_STATUS, c.status, locale)}</Badge></TD>
                  <TD className="whitespace-nowrap text-xs">{date(c.createdAt, locale)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
