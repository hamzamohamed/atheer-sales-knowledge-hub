import { requireStaffPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, Field, Input, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { upsertRoleAction } from "@/server/ops-actions";
import { PermissionCheckboxes } from "@/components/permission-checkboxes";
import { ALL_PERMISSIONS, PERMISSIONS } from "@/lib/auth/permissions";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  await requireStaffPage("admin.roles");
  const { t, locale } = await getT();
  const roles = await db.role.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  const fields = (r?: (typeof roles)[number]) => (
    <>
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("Key", "المفتاح")}><Input name="key" dir="ltr" required defaultValue={r?.key} readOnly={!!r} /></Field>
        <Field label={t("Name (EN)", "الاسم (إنجليزي)")}><Input name="name" required defaultValue={r?.name} /></Field>
        <Field label={t("Name (AR)", "الاسم (عربي)")}><Input name="nameAr" required defaultValue={r?.nameAr} /></Field>
      </div>
      <Field label={t("Description", "الوصف")}><Input name="description" defaultValue={r?.description ?? ""} /></Field>
      <PermissionCheckboxes locale={locale} selected={r?.permissions ?? []} />
    </>
  );
  return (
    <div>
      <PageHeader
        title={t("Roles & permissions", "الأدوار والصلاحيات")}
        description={t("Roles define default permissions. Departments can add more and each employee can have individual grants or denials. All checks run on the server.", "الأدوار تحدد الصلاحيات الافتراضية، ويمكن للأقسام إضافة المزيد، ولكل موظف منح أو منع فردي. جميع الفحوصات تتم على الخادم.")}
        actions={<FormDialog label={t("+ Role", "+ دور")} title={t("New role", "دور جديد")} action={upsertRoleAction} submitLabel={t("Save", "حفظ")} wide>{fields()}</FormDialog>}
      />
      <Card>
        <Table>
          <THead>
            <tr>
              <TH className="sticky start-0 bg-muted">{t("Permission", "الصلاحية")}</TH>
              {roles.map((r) => (
                <TH key={r.id} className="text-center">
                  <div>{locale === "ar" ? r.nameAr : r.name}</div>
                  <div className="text-[10px] font-normal">{r._count.users} {t("users", "مستخدم")}</div>
                  {r.permissions.includes("*") ? <Badge tone="danger">{t("locked", "مقفل")}</Badge> : <FormDialog variant="link" size="sm" label={t("edit", "تعديل")} title={locale === "ar" ? r.nameAr : r.name} action={upsertRoleAction} submitLabel={t("Save", "حفظ")} wide>{fields(r)}</FormDialog>}
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {ALL_PERMISSIONS.map((p) => (
              <TR key={p}>
                <TD className="sticky start-0 bg-card text-xs">{PERMISSIONS[p][locale]}<div className="ltr text-[10px] text-muted-foreground">{p}</div></TD>
                {roles.map((r) => <TD key={r.id} className="text-center">{r.permissions.includes("*") || r.permissions.includes(p) ? <span className="text-success">●</span> : <span className="text-muted-foreground/40">○</span>}</TD>)}
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
