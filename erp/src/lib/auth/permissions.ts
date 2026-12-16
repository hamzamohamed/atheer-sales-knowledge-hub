/**
 * Permission catalogue + resolution. Pure module (no DB) so it is unit-testable and
 * shared by server actions, route handlers and UI gating.
 *
 * Effective permissions = role ∪ department grants ∪ user GRANT overrides − user DENY overrides.
 * DENY always wins. `*` (super admin) grants everything except explicit DENYs.
 */

export const PERMISSIONS = {
  "dashboard.view": { group: "dashboard", en: "View executive dashboard", ar: "عرض لوحة الإدارة" },

  "customers.read": { group: "crm", en: "View assigned customers", ar: "عرض العملاء المسندين" },
  "customers.readAll": { group: "crm", en: "View all customers", ar: "عرض جميع العملاء" },
  "customers.write": { group: "crm", en: "Create & edit customers", ar: "إضافة وتعديل العملاء" },
  "customers.portalAccess": { group: "crm", en: "Manage customer portal logins", ar: "إدارة حسابات دخول العملاء" },
  "customers.delete": { group: "crm", en: "Permanently delete leads & prospects", ar: "حذف العملاء المحتملين نهائيًا" },

  "measurements.read": { group: "measurements", en: "View measurement visits", ar: "عرض زيارات القياس" },
  "measurements.write": { group: "measurements", en: "Book & edit measurement visits", ar: "حجز وتعديل زيارات القياس" },
  "measurements.dispatch": { group: "measurements", en: "Dispatch surveyors", ar: "إرسال فني القياس" },

  "pricing.calculate": { group: "pricing", en: "Use pricing calculator", ar: "استخدام حاسبة التسعير" },
  "pricing.viewCost": { group: "pricing", en: "View internal costs & margins (sensitive)", ar: "عرض التكاليف والأرباح الداخلية (حساس)" },
  "materials.read": { group: "pricing", en: "View material library", ar: "عرض مكتبة الخامات" },
  "materials.manage": { group: "pricing", en: "Manage materials & purchase prices", ar: "إدارة الخامات وأسعار الشراء" },
  "templates.manage": { group: "pricing", en: "Manage product templates", ar: "إدارة قوالب المنتجات" },

  "quotes.read": { group: "sales", en: "View quotations", ar: "عرض عروض الأسعار" },
  "quotes.write": { group: "sales", en: "Create & edit draft quotations", ar: "إنشاء وتعديل عروض الأسعار" },
  "quotes.approve": { group: "sales", en: "Approve quotations", ar: "اعتماد عروض الأسعار" },
  "quotes.approveDiscount": { group: "sales", en: "Approve discounts above the limit", ar: "اعتماد خصم يتجاوز الحد" },

  "finance.read": { group: "finance", en: "View invoices, payments & statements", ar: "عرض الفواتير والمدفوعات وكشوف الحساب" },
  "finance.invoice": { group: "finance", en: "Issue & void invoices", ar: "إصدار وإلغاء الفواتير" },
  "finance.payment": { group: "finance", en: "Record payments & refunds", ar: "تسجيل المدفوعات والمرتجعات" },

  "projects.read": { group: "projects", en: "View projects", ar: "عرض المشاريع" },
  "projects.write": { group: "projects", en: "Manage projects & tasks", ar: "إدارة المشاريع والمهام" },
  "projects.approveDesign": { group: "projects", en: "Approve designs", ar: "اعتماد التصاميم" },
  "projects.releaseManufacturing": { group: "projects", en: "Release to manufacturing", ar: "إطلاق للتصنيع" },

  "hr.read": { group: "hr", en: "View employees", ar: "عرض الموظفين" },
  "hr.manage": { group: "hr", en: "Manage employees & departments", ar: "إدارة الموظفين والأقسام" },
  "hr.viewSalary": { group: "hr", en: "View salaries (sensitive)", ar: "عرض الرواتب (حساس)" },
  "hr.attendance": { group: "hr", en: "Manage attendance records", ar: "إدارة سجلات الحضور" },

  "admin.roles": { group: "admin", en: "Manage roles & permissions", ar: "إدارة الأدوار والصلاحيات" },
  "admin.settings": { group: "admin", en: "Manage system settings", ar: "إدارة إعدادات النظام" },
  "admin.audit": { group: "admin", en: "View audit logs", ar: "عرض سجل التدقيق" },
} as const;

export type Permission = keyof typeof PERMISSIONS | "*";
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[];

export const PERMISSION_GROUPS: Record<string, { en: string; ar: string }> = {
  dashboard: { en: "Dashboard", ar: "لوحة التحكم" },
  crm: { en: "Customers", ar: "العملاء" },
  measurements: { en: "Measurements", ar: "القياسات" },
  pricing: { en: "Pricing & materials", ar: "التسعير والخامات" },
  sales: { en: "Quotations", ar: "عروض الأسعار" },
  finance: { en: "Finance", ar: "المالية" },
  projects: { en: "Projects", ar: "المشاريع" },
  hr: { en: "HR", ar: "الموارد البشرية" },
  admin: { en: "Administration", ar: "الإدارة" },
};

export type PermissionSource = {
  rolePermissions: string[];
  departmentPermissions: string[];
  overrides: { permission: string; effect: "GRANT" | "DENY" }[];
};

export function resolvePermissions(src: PermissionSource): Set<string> {
  const set = new Set<string>([...src.rolePermissions, ...src.departmentPermissions]);
  for (const o of src.overrides) if (o.effect === "GRANT") set.add(o.permission);
  const denies = src.overrides.filter((o) => o.effect === "DENY").map((o) => o.permission);
  if (set.has("*")) {
    const all = new Set<string>(ALL_PERMISSIONS);
    all.add("*");
    for (const d of denies) all.delete(d);
    return all;
  }
  for (const d of denies) set.delete(d);
  return set;
}

export function isValidPermission(p: string): p is keyof typeof PERMISSIONS {
  return p in PERMISSIONS;
}

/** Default role definitions used by the seed. */
export const DEFAULT_ROLES: { key: string; name: string; nameAr: string; permissions: Permission[] }[] = [
  { key: "admin", name: "System Administrator", nameAr: "مدير النظام", permissions: ["*"] },
  {
    key: "executive", name: "Executive Management", nameAr: "الإدارة التنفيذية",
    permissions: ALL_PERMISSIONS.filter((p) => !p.startsWith("admin.roles")),
  },
  {
    key: "sales", name: "Sales Consultant", nameAr: "مستشار مبيعات",
    permissions: ["dashboard.view", "customers.read", "customers.write", "measurements.read", "measurements.write",
      "pricing.calculate", "materials.read", "quotes.read", "quotes.write", "finance.read", "projects.read"],
  },
  {
    key: "sales_manager", name: "Sales Manager", nameAr: "مدير المبيعات",
    permissions: ["dashboard.view", "customers.read", "customers.readAll", "customers.write", "customers.portalAccess", "customers.delete",
      "measurements.read", "measurements.write", "measurements.dispatch", "pricing.calculate", "pricing.viewCost",
      "materials.read", "quotes.read", "quotes.write", "quotes.approve", "quotes.approveDiscount", "finance.read", "projects.read", "hr.read"],
  },
  {
    key: "accountant", name: "Accountant", nameAr: "محاسب",
    permissions: ["dashboard.view", "customers.read", "customers.readAll", "measurements.read", "quotes.read",
      "finance.read", "finance.invoice", "finance.payment", "projects.read", "pricing.viewCost"],
  },
  {
    key: "designer", name: "Interior Designer", nameAr: "مصمم داخلي",
    permissions: ["customers.read", "measurements.read", "pricing.calculate", "materials.read", "quotes.read", "projects.read", "projects.write"],
  },
  {
    key: "production", name: "Production Manager", nameAr: "مدير الإنتاج",
    permissions: ["dashboard.view", "customers.read", "customers.readAll", "projects.read", "projects.write",
      "projects.releaseManufacturing", "materials.read", "materials.manage", "templates.manage", "pricing.viewCost", "pricing.calculate"],
  },
  {
    key: "surveyor", name: "Site Surveyor", nameAr: "فني قياس",
    permissions: ["measurements.read", "measurements.write", "customers.read", "projects.read"],
  },
  {
    key: "hr", name: "HR Officer", nameAr: "موظف موارد بشرية",
    permissions: ["hr.read", "hr.manage", "hr.viewSalary", "hr.attendance"],
  },
];
