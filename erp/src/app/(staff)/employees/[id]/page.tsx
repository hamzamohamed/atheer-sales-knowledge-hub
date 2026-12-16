import { notFound } from "next/navigation";
import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, Notice, PageHeader, Select, Stat, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { resetPasswordAction, setPermissionOverridesAction, updateEmployeeAction } from "@/server/ops-actions";
import { PERMISSIONS, PERMISSION_GROUPS, ALL_PERMISSIONS, resolvePermissions } from "@/lib/auth/permissions";
import { EmployeeFields } from "../employee-fields";
import { date, dateTime, money } from "@/lib/format";
import { TASK_STATUS, lbl, tone } from "@/lib/labels";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaffPage("hr.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const e = await db.employee.findUnique({
    where: { id },
    include: {
      user: { include: { role: true, permissionOverrides: true } }, department: true, manager: { include: { user: true } }, reports: { include: { user: true } },
      attendance: { orderBy: { date: "desc" }, take: 14 },
      assignedTasks: { include: { project: true }, orderBy: { updatedAt: "desc" }, take: 20 },
    },
  });
  if (!e) notFound();
  const showSalary = can(u, "hr.viewSalary");
  const [roles, departments, all, quoteStats, wonStats, customers] = await Promise.all([
    db.role.findMany({ orderBy: { name: "asc" } }),
    db.department.findMany({ orderBy: { code: "asc" } }),
    db.employee.findMany({ include: { user: true }, where: { id: { not: e.id } } }),
    db.quotation.count({ where: { createdById: e.userId } }),
    db.quotation.aggregate({ where: { createdById: e.userId, status: "APPROVED" }, _sum: { total: true }, _count: true }),
    db.customer.count({ where: { ownerId: e.id } }),
  ]);
  const opt = {
    roles: roles.map((r) => ({ id: r.id, label: locale === "ar" ? r.nameAr : r.name })),
    departments: departments.map((d) => ({ id: d.id, label: locale === "ar" ? d.nameAr : d.name })),
    managers: all.map((x) => ({ id: x.id, label: x.user.name })),
  };
  const overrides = new Map(e.user.permissionOverrides.map((o) => [o.permission, o.effect]));
  const effective = resolvePermissions({ rolePermissions: e.user.role?.permissions ?? [], departmentPermissions: e.department?.permissions ?? [], overrides: e.user.permissionOverrides });
  const fromRole = new Set([...(e.user.role?.permissions ?? []), ...(e.department?.permissions ?? [])]);
  const isSuper = effective.has("*");
  const doneTasks = e.assignedTasks.filter((x) => x.status === "DONE").length;
  const hours = e.attendance.reduce((a, r) => a + (r.checkOut ? (r.checkOut.getTime() - r.checkIn.getTime()) / 3600_000 : 0), 0);

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2">{e.user.name} {!e.user.active && <Badge tone="danger">{t("Disabled", "معطل")}</Badge>}</span>}
        description={<span>{locale === "ar" ? e.jobTitleAr ?? e.jobTitle : e.jobTitle} · <span className="ltr">{e.code} · {e.user.email}</span></span>}
        actions={can(u, "hr.manage") && (
          <div className="flex gap-2">
            <FormDialog label={t("Edit", "تعديل")} title={t("Edit employee", "تعديل الموظف")} action={updateEmployeeAction} submitLabel={t("Save", "حفظ")} wide>
              <input type="hidden" name="id" value={e.id} />
              <EmployeeFields locale={locale} e={{ ...e, name: e.user.name, roleId: e.user.roleId, active: e.user.active }} {...opt} showSalary={showSalary} />
            </FormDialog>
            <FormDialog variant="outline" label={t("Reset password", "إعادة تعيين كلمة المرور")} title={t("Reset password", "إعادة تعيين كلمة المرور")} description={t("All active sessions of this user will be signed out.", "سيتم تسجيل خروج جميع جلسات المستخدم.")} action={resetPasswordAction} submitLabel={t("Reset", "تعيين")}>
              <input type="hidden" name="userId" value={e.userId} />
              <Field label={t("Temporary password", "كلمة مرور مؤقتة")} hint={t("10+ characters with letters and numbers. The user must change it at next sign-in.", "10 أحرف على الأقل بحروف وأرقام. سيُطلب من المستخدم تغييرها عند الدخول.")}><Input name="password" dir="ltr" required minLength={10} autoComplete="off" /></Field>
            </FormDialog>
          </div>
        )}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label={t("Customers owned", "العملاء المسندون")} value={customers} />
        <Stat label={t("Quotations created", "العروض المنشأة")} value={quoteStats} />
        <Stat label={t("Won (approved)", "العروض المعتمدة")} value={`${wonStats._count}`} hint={money(wonStats._sum.total ?? 0, locale)} />
        <Stat label={t("Tasks done (recent)", "المهام المنجزة (الأخيرة)")} value={`${doneTasks} / ${e.assignedTasks.length}`} />
        <Stat label={t("Hours (last 14 days)", "الساعات (آخر 14 يوم)")} value={hours.toFixed(1)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>{t("Profile", "الملف")}</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            <p>{t("Department", "القسم")}: <b>{e.department ? (locale === "ar" ? e.department.nameAr : e.department.name) : "—"}</b></p>
            <p>{t("Role", "الدور")}: <b>{e.user.role ? (locale === "ar" ? e.user.role.nameAr : e.user.role.name) : "—"}</b></p>
            <p>{t("Reports to", "المدير المباشر")}: <b>{e.manager?.user.name ?? "—"}</b></p>
            <p>{t("Direct reports", "المرؤوسون")}: {e.reports.map((r) => r.user.name).join("، ") || "—"}</p>
            <p>{t("Phone", "الهاتف")}: <span className="ltr">{e.phone ?? "—"}</span></p>
            <p>{t("Hire date", "تاريخ التعيين")}: {date(e.hireDate, locale)}</p>
            <p>{t("Last login", "آخر دخول")}: {e.user.lastLoginAt ? dateTime(e.user.lastLoginAt, locale) : "—"}</p>
            <p>{t("Monthly salary", "الراتب الشهري")}: {showSalary ? <b>{e.monthlySalary ? money(e.monthlySalary, locale) : "—"}</b> : <span className="text-muted-foreground">🔒 {t("restricted", "مقيد")}</span>}</p>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t("Assigned tasks", "المهام المسندة")}</CardTitle></CardHeader>
          <Table>
            <TBody>
              {e.assignedTasks.map((x) => (
                <TR key={x.id}><TD>{x.title}</TD><TD className="ltr text-xs">{x.project?.code ?? "—"}</TD><TD><Badge tone={tone(TASK_STATUS, x.status)}>{lbl(TASK_STATUS, x.status, locale)}</Badge></TD><TD className="text-xs">{date(x.dueDate, locale)}</TD></TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("Attendance (last 14 days)", "الحضور (آخر 14 يوم)")}</CardTitle></CardHeader>
          <Table>
            <THead><tr><TH>{t("Date", "التاريخ")}</TH><TH>{t("In", "دخول")}</TH><TH>{t("Out", "خروج")}</TH></tr></THead>
            <TBody>
              {e.attendance.map((a) => (
                <TR key={a.id}><TD className="text-xs">{date(a.date, locale)}</TD><TD className="ltr text-xs">{new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit" }).format(a.checkIn)}</TD><TD className="ltr text-xs">{a.checkOut ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit" }).format(a.checkOut) : "—"}</TD></TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t("Individual permissions", "الصلاحيات الفردية")}</CardTitle></CardHeader>
          <CardContent>
            {isSuper ? <Notice tone="info">{t("Super-admin role: has every permission.", "دور المدير العام: يملك جميع الصلاحيات.")}</Notice> : can(u, "admin.roles") ? (
              e.userId === u.id ? <Notice>{t("You cannot change your own permissions.", "لا يمكنك تعديل صلاحياتك بنفسك.")}</Notice> : (
                <ActionForm action={setPermissionOverridesAction} submitLabel={t("Save permissions", "حفظ الصلاحيات")}>
                  <input type="hidden" name="userId" value={e.userId} />
                  <p className="mb-3 text-xs text-muted-foreground">{t("Inherit = from role/department. Grant or Deny overrides for this person only. Deny always wins.", "وراثة = من الدور/القسم. منح أو منع يطبق على هذا الشخص فقط. المنع له الأولوية دائمًا.")}</p>
                  <div className="grid gap-x-6 gap-y-1 md:grid-cols-2">
                    {Object.entries(PERMISSION_GROUPS).map(([g, gl]) => (
                      <div key={g} className="mb-2">
                        <p className="mb-1 text-xs font-bold text-muted-foreground">{gl[locale]}</p>
                        {ALL_PERMISSIONS.filter((p) => PERMISSIONS[p].group === g).map((p) => (
                          <div key={p} className="flex items-center justify-between gap-2 py-0.5 text-sm">
                            <span className={effective.has(p) ? "" : "text-muted-foreground line-through decoration-muted-foreground/40"}>{PERMISSIONS[p][locale]}</span>
                            <Select name={`perm:${p}`} defaultValue={overrides.get(p) ?? ""} className="h-7 w-28 text-xs">
                              <option value="">{t("Inherit", "وراثة")}{fromRole.has(p) ? " ✓" : ""}</option>
                              <option value="GRANT">{t("Grant", "منح")}</option>
                              <option value="DENY">{t("Deny", "منع")}</option>
                            </Select>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </ActionForm>
              )
            ) : (
              <div className="flex flex-wrap gap-1">{[...effective].map((p) => <Badge key={p}>{p}</Badge>)}</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
