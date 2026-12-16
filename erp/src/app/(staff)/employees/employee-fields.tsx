import { Field, Input, Select } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

type Opt = { id: string; label: string };
type E = { name?: string; jobTitle?: string; jobTitleAr?: string | null; roleId?: string | null; departmentId?: string | null; managerId?: string | null; phone?: string | null; hireDate?: Date | null; monthlySalary?: unknown; active?: boolean };

export function EmployeeFields({ locale, e, roles, departments, managers, showSalary, create }: { locale: Locale; e?: E; roles: Opt[]; departments: Opt[]; managers: Opt[]; showSalary: boolean; create?: boolean }) {
  const t = tr(locale);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("Full name", "الاسم الكامل")}><Input name="name" required defaultValue={e?.name} /></Field>
      {create && <Field label={t("Login email", "بريد الدخول")}><Input name="email" type="email" dir="ltr" required /></Field>}
      {create && <Field label={t("Temporary password", "كلمة مرور مؤقتة")} hint={t("10+ characters with letters and numbers. The employee must change it at first sign-in.", "10 أحرف على الأقل بحروف وأرقام. سيُطلب من الموظف تغييرها عند أول دخول.")}><Input name="password" dir="ltr" required minLength={10} autoComplete="off" /></Field>}
      <Field label={t("Job title (EN)", "المسمى (إنجليزي)")}><Input name="jobTitle" required defaultValue={e?.jobTitle} /></Field>
      <Field label={t("Job title (AR)", "المسمى الوظيفي")}><Input name="jobTitleAr" defaultValue={e?.jobTitleAr ?? ""} /></Field>
      <Field label={t("Role", "الدور")}><Select name="roleId" required defaultValue={e?.roleId ?? ""}><option value="" disabled>—</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select></Field>
      <Field label={t("Department", "القسم")}><Select name="departmentId" defaultValue={e?.departmentId ?? ""}><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</Select></Field>
      <Field label={t("Reports to", "المدير المباشر")}><Select name="managerId" defaultValue={e?.managerId ?? ""}><option value="">—</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select></Field>
      <Field label={t("Phone", "الهاتف")}><Input name="phone" dir="ltr" defaultValue={e?.phone ?? ""} /></Field>
      <Field label={t("Hire date", "تاريخ التعيين")}><Input type="date" name="hireDate" defaultValue={e?.hireDate?.toISOString().slice(0, 10)} /></Field>
      {showSalary && <Field label={t("Monthly salary (SAR) — sensitive", "الراتب الشهري (ر.س) — حساس")}><Input type="number" step="0.01" min={0} name="monthlySalary" defaultValue={e?.monthlySalary ? String(e.monthlySalary) : ""} /></Field>}
      {!create && <Field label={t("Account status", "حالة الحساب")}><Select name="active" defaultValue={String(e?.active ?? true)}><option value="true">{t("Active", "نشط")}</option><option value="false">{t("Disabled", "معطل")}</option></Select></Field>}
    </div>
  );
}
