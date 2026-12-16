import Link from "next/link";
import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, Input, Button, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { createEmployeeAction } from "@/server/ops-actions";
import { EmployeeFields } from "./employee-fields";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Employees" };

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireStaffPage("hr.read");
  const { t, locale } = await getT();
  const { q = "" } = await searchParams;
  const where: Prisma.EmployeeWhereInput = q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { user: { email: { contains: q, mode: "insensitive" } } }, { jobTitle: { contains: q, mode: "insensitive" } }, { jobTitleAr: { contains: q } }] } : {};
  const [employees, roles, departments, all] = await Promise.all([
    db.employee.findMany({ where, include: { user: { include: { role: true } }, department: true, manager: { include: { user: true } }, _count: { select: { assignedTasks: { where: { status: { not: "DONE" } } }, assignedCustomers: true } } }, orderBy: { code: "asc" } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
    db.department.findMany({ orderBy: { code: "asc" } }),
    db.employee.findMany({ include: { user: true } }),
  ]);
  const opt = {
    roles: roles.map((r) => ({ id: r.id, label: locale === "ar" ? r.nameAr : r.name })),
    departments: departments.map((d) => ({ id: d.id, label: locale === "ar" ? d.nameAr : d.name })),
    managers: all.map((e) => ({ id: e.id, label: e.user.name })),
  };
  return (
    <div>
      <PageHeader
        title={t("Employees", "الموظفون")}
        description={t("Each employee has an individual login, role, department and reporting line.", "لكل موظف حساب دخول مستقل ودور وقسم ومدير مباشر.")}
        actions={can(u, "hr.manage") && (
          <FormDialog label={t("+ Employee", "+ موظف")} title={t("New employee account", "حساب موظف جديد")} action={createEmployeeAction} submitLabel={t("Create", "إنشاء")} wide redirectTo="/employees/:id">
            <EmployeeFields locale={locale} {...opt} showSalary={can(u, "hr.viewSalary")} create />
          </FormDialog>
        )}
      />
      <form className="mb-4 flex gap-2"><Input name="q" defaultValue={q} placeholder={t("Search…", "بحث…")} className="max-w-xs" /><Button variant="outline">{t("Search", "بحث")}</Button></form>
      <Card>
        <Table>
          <THead><tr><TH>{t("Code", "الكود")}</TH><TH>{t("Name", "الاسم")}</TH><TH>{t("Job title", "المسمى")}</TH><TH>{t("Department", "القسم")}</TH><TH>{t("Role", "الدور")}</TH><TH>{t("Reports to", "المدير")}</TH><TH>{t("Open tasks", "مهام مفتوحة")}</TH><TH>{t("Customers", "العملاء")}</TH><TH>{t("Status", "الحالة")}</TH></tr></THead>
          <TBody>
            {employees.map((e) => (
              <TR key={e.id}>
                <TD className="ltr text-xs">{e.code}</TD>
                <TD><Link href={`/employees/${e.id}`} className="font-semibold text-primary hover:underline">{e.user.name}</Link><div className="ltr text-xs text-muted-foreground">{e.user.email}</div></TD>
                <TD>{locale === "ar" ? e.jobTitleAr ?? e.jobTitle : e.jobTitle}</TD>
                <TD>{e.department ? (locale === "ar" ? e.department.nameAr : e.department.name) : "—"}</TD>
                <TD><Badge tone="primary">{e.user.role ? (locale === "ar" ? e.user.role.nameAr : e.user.role.name) : "—"}</Badge></TD>
                <TD>{e.manager?.user.name ?? "—"}</TD>
                <TD>{e._count.assignedTasks}</TD>
                <TD>{e._count.assignedCustomers}</TD>
                <TD>{e.user.active ? <Badge tone="success">{t("Active", "نشط")}</Badge> : <Badge tone="danger">{t("Disabled", "معطل")}</Badge>}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
