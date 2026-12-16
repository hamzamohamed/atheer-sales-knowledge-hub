import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, PageHeader, Select } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { upsertDepartmentAction } from "@/server/ops-actions";
import { PermissionCheckboxes } from "@/components/permission-checkboxes";

export const metadata = { title: "Organization" };

export default async function DepartmentsPage() {
  const u = await requireStaffPage("hr.read");
  const { t, locale } = await getT();
  const [departments, employees] = await Promise.all([
    db.department.findMany({ include: { employees: { include: { user: true } }, parent: true }, orderBy: { code: "asc" } }),
    db.employee.findMany({ include: { user: true, manager: true } }),
  ]);
  const manage = can(u, "hr.manage");
  const fields = (d?: (typeof departments)[number]) => (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Code", "الكود")}><Input name="code" dir="ltr" required defaultValue={d?.code} /></Field>
        <Field label={t("Parent", "القسم الأعلى")}><Select name="parentId" defaultValue={d?.parentId ?? ""}><option value="">—</option>{departments.filter((x) => x.id !== d?.id).map((x) => <option key={x.id} value={x.id}>{locale === "ar" ? x.nameAr : x.name}</option>)}</Select></Field>
        <Field label={t("Name (EN)", "الاسم (إنجليزي)")}><Input name="name" required defaultValue={d?.name} /></Field>
        <Field label={t("Name (AR)", "الاسم (عربي)")}><Input name="nameAr" required defaultValue={d?.nameAr} /></Field>
      </div>
      {can(u, "admin.roles") && <Field label={t("Department-wide extra permissions", "صلاحيات إضافية لكل القسم")}><PermissionCheckboxes locale={locale} selected={d?.permissions ?? []} /></Field>}
    </>
  );
  // Reporting tree (by manager).
  const roots = employees.filter((e) => !e.managerId);
  const childrenOf = (id: string) => employees.filter((e) => e.managerId === id);
  const Node = ({ id, name, title }: { id: string; name: string; title: string }): React.ReactNode => (
    <li className="mt-1">
      <div className="inline-block rounded-md border bg-card px-2 py-1 text-sm"><b>{name}</b> <span className="text-xs text-muted-foreground">· {title}</span></div>
      {childrenOf(id).length > 0 && <ul className="ms-5 border-s ps-3">{childrenOf(id).map((c) => <Node key={c.id} id={c.id} name={c.user.name} title={locale === "ar" ? c.jobTitleAr ?? c.jobTitle : c.jobTitle} />)}</ul>}
    </li>
  );
  return (
    <div>
      <PageHeader title={t("Organization", "الهيكل التنظيمي")} actions={manage && <FormDialog label={t("+ Department", "+ قسم")} title={t("New department", "قسم جديد")} action={upsertDepartmentAction} submitLabel={t("Save", "حفظ")} wide>{fields()}</FormDialog>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {departments.map((d) => (
            <Card key={d.id}>
              <CardHeader>
                <CardTitle>{locale === "ar" ? d.nameAr : d.name} <span className="ltr text-xs text-muted-foreground">{d.code}</span></CardTitle>
                {manage && <FormDialog variant="ghost" label={t("Edit", "تعديل")} title={d.code} action={upsertDepartmentAction} submitLabel={t("Save", "حفظ")} wide>{fields(d)}</FormDialog>}
              </CardHeader>
              <CardContent className="text-sm">
                {d.parent && <p className="text-xs text-muted-foreground">{t("Under", "يتبع")}: {locale === "ar" ? d.parent.nameAr : d.parent.name}</p>}
                <p>{d.employees.map((e) => e.user.name).join("، ") || "—"}</p>
                {d.permissions.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{d.permissions.map((p) => <Badge key={p} tone="accent">{p}</Badge>)}</div>}
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader><CardTitle>{t("Reporting hierarchy", "التسلسل الإداري")}</CardTitle></CardHeader>
          <CardContent><ul>{roots.map((r) => <Node key={r.id} id={r.id} name={r.user.name} title={locale === "ar" ? r.jobTitleAr ?? r.jobTitle : r.jobTitle} />)}</ul></CardContent>
        </Card>
      </div>
    </div>
  );
}
