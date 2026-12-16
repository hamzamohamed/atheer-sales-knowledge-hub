import type { Permission } from "@/lib/auth/permissions";

/**
 * Navigation + module status registry. `status` is shown honestly in the UI:
 *  live    – implemented, persisted and permission-enforced
 *  partial – core implemented, parts of the spec still missing (see /modules)
 *  planned – not implemented yet
 */
export type ModuleStatus = "live" | "partial" | "planned";
export type NavItem = {
  module: number; href: string; en: string; ar: string; icon: string;
  permission?: Permission; status: ModuleStatus; section: "main" | "sales" | "ops" | "people" | "admin";
  note?: { en: string; ar: string };
};

export const NAV: NavItem[] = [
  { module: 1, href: "/dashboard", en: "Executive dashboard", ar: "لوحة الإدارة", icon: "gauge", permission: "dashboard.view", status: "live", section: "main" },
  { module: 3, href: "/me", en: "My workspace", ar: "مساحتي", icon: "user", status: "live", section: "main" },
  { module: 5, href: "/customers", en: "Customers (CRM)", ar: "العملاء", icon: "users", permission: "customers.read", status: "live", section: "sales" },
  { module: 8, href: "/measurements", en: "Site measurements", ar: "زيارات القياس", icon: "ruler", permission: "measurements.read", status: "live", section: "sales" },
  { module: 9, href: "/pricing", en: "Pricing calculator", ar: "حاسبة التسعير", icon: "calculator", permission: "pricing.calculate", status: "live", section: "sales" },
  { module: 14, href: "/quotations", en: "Quotations", ar: "عروض الأسعار", icon: "file-text", permission: "quotes.read", status: "partial", section: "sales", note: { en: "Contracts module not yet built", ar: "وحدة العقود لم تُبنَ بعد" } },
  { module: 10, href: "/materials", en: "Material library", ar: "مكتبة الخامات", icon: "layers", permission: "materials.read", status: "live", section: "sales" },
  { module: 11, href: "/templates", en: "Product configurator", ar: "قوالب المنتجات", icon: "boxes", permission: "pricing.calculate", status: "live", section: "sales" },
  { module: 16, href: "/finance", en: "Invoices & payments", ar: "الفواتير والمدفوعات", icon: "wallet", permission: "finance.read", status: "live", section: "ops" },
  { module: 21, href: "/projects", en: "Projects & tasks", ar: "المشاريع والمهام", icon: "kanban", permission: "projects.read", status: "live", section: "ops" },
  { module: 3, href: "/employees", en: "Employees & HR", ar: "الموظفون", icon: "id-card", permission: "hr.read", status: "partial", section: "people", note: { en: "Payroll & leave not yet built", ar: "الرواتب والإجازات لم تُبنَ بعد" } },
  { module: 2, href: "/departments", en: "Organization", ar: "الهيكل التنظيمي", icon: "network", permission: "hr.read", status: "live", section: "people" },
  { module: 4, href: "/roles", en: "Roles & permissions", ar: "الأدوار والصلاحيات", icon: "shield", permission: "admin.roles", status: "live", section: "admin" },
  { module: 26, href: "/settings", en: "System settings", ar: "إعدادات النظام", icon: "settings", permission: "admin.settings", status: "live", section: "admin" },
  { module: 27, href: "/audit", en: "Audit log", ar: "سجل التدقيق", icon: "history", permission: "admin.audit", status: "live", section: "admin" },
  { module: 0, href: "/modules", en: "Module status", ar: "حالة الوحدات", icon: "list-checks", status: "live", section: "admin" },
];

/** All 28 specified modules with honest implementation status. */
export const MODULES: { n: number; en: string; ar: string; status: ModuleStatus; detail: { en: string; ar: string } }[] = [
  { n: 1, en: "Executive Administration Dashboard", ar: "لوحة الإدارة التنفيذية", status: "live", detail: { en: "KPIs, receivables, pipeline & project charts, upcoming visits", ar: "مؤشرات، مستحقات، رسوم بيانية للمبيعات والمشاريع، الزيارات القادمة" } },
  { n: 2, en: "Organizational Structure", ar: "الهيكل التنظيمي", status: "live", detail: { en: "Departments, hierarchy, department-level permissions", ar: "الأقسام والتسلسل وصلاحيات القسم" } },
  { n: 3, en: "Employee Management & HRM", ar: "إدارة الموظفين", status: "partial", detail: { en: "Profiles, logins, reporting lines, attendance, task/customer/project KPIs. Missing: payroll, leave, documents", ar: "الملفات والحسابات والتسلسل والحضور ومؤشرات الأداء. ينقص: الرواتب والإجازات والمستندات" } },
  { n: 4, en: "User Accounts & Custom Permissions", ar: "الحسابات والصلاحيات", status: "live", detail: { en: "Roles, department grants, per-user grant/deny, sensitive-field permissions, server-side enforcement", ar: "أدوار ومنح للأقسام وسماح/منع لكل موظف وصلاحيات الحقول الحساسة مع فرضها على الخادم" } },
  { n: 5, en: "Customer Relationship Management", ar: "إدارة علاقات العملاء", status: "live", detail: { en: "Customers, owners, statuses, record-level isolation", ar: "العملاء والمسؤولون والحالات وعزل السجلات" } },
  { n: 6, en: "Marketing & Lead Management", ar: "التسويق والعملاء المحتملون", status: "partial", detail: { en: "Lead source & status only. Missing: campaigns, lead scoring", ar: "مصدر وحالة العميل فقط. ينقص: الحملات وتقييم العملاء" } },
  { n: 7, en: "Customer Service", ar: "خدمة العملاء", status: "planned", detail: { en: "Not implemented", ar: "غير منفذ" } },
  { n: 8, en: "Site Measurement Management", ar: "إدارة زيارات القياس", status: "live", detail: { en: "Booking, fee invoice (SAR 150 default), payment-evidence gate before dispatch, calendar", ar: "الحجز وفاتورة الرسوم (150 ر.س افتراضيًا) وشرط إثبات الدفع قبل الإرسال والتقويم" } },
  { n: 9, en: "Furniture & Interior Pricing Calculator", ar: "حاسبة تسعير الأثاث", status: "live", detail: { en: "Deterministic engine: boards, edge banding, cutting, hardware, labour, install, waste, overhead, margin, discount, VAT", ar: "محرك حتمي: ألواح، شريط حافة، قص، إكسسوارات، عمالة، تركيب، هالك، مصاريف، ربح، خصم، ضريبة" } },
  { n: 10, en: "Material Library & Supplier Pricing", ar: "مكتبة الخامات وأسعار الموردين", status: "live", detail: { en: "Materials, suppliers, append-only price history", ar: "الخامات والموردون وسجل أسعار غير قابل للتعديل" } },
  { n: 11, en: "Parametric Product Configurator", ar: "مُهيئ المنتجات البارامتري", status: "live", detail: { en: "JSON rule templates with validated formulas", ar: "قوالب قواعد بصيغ معادلات يتم التحقق منها" } },
  { n: 12, en: "Bill of Materials (BOM)", ar: "قائمة المواد", status: "partial", detail: { en: "Estimated panel/material list per item. Missing: verified cutting list & nesting optimiser", ar: "قائمة ألواح ومواد تقديرية لكل بند. ينقص: قائمة قص معتمدة ومحسن التقطيع" } },
  { n: 13, en: "Sales & Design Management", ar: "المبيعات والتصميم", status: "partial", detail: { en: "Sales pipeline & design approval gate. Missing: design file management", ar: "مسار المبيعات وبوابة اعتماد التصميم. ينقص: إدارة ملفات التصميم" } },
  { n: 14, en: "Quotations & Contracts", ar: "عروض الأسعار والعقود", status: "partial", detail: { en: "Preliminary/final quotations, approval, immutable snapshots, PDF via print. Missing: contracts & e-signature", ar: "عروض مبدئية/نهائية واعتماد ولقطات ثابتة وPDF عبر الطباعة. ينقص: العقود والتوقيع" } },
  { n: 15, en: "Customer Financial Accounts", ar: "الحسابات المالية للعملاء", status: "live", detail: { en: "Invoices, payments, deposits, refunds, credit, running-balance statement", ar: "فواتير ومدفوعات وعربون ومرتجعات ورصيد وكشف حساب" } },
  { n: 16, en: "Invoices & Payment Management", ar: "الفواتير والمدفوعات", status: "live", detail: { en: "Invoice types, allocation, evidence required, void rules. Not ZATCA e-invoicing certified", ar: "أنواع الفواتير والتخصيص وإثبات إلزامي وقواعد الإلغاء. غير معتمد للفوترة الإلكترونية (زاتكا)" } },
  { n: 17, en: "Procurement & Supplier Management", ar: "المشتريات والموردون", status: "planned", detail: { en: "Suppliers exist in material library; purchase orders not implemented", ar: "الموردون موجودون في مكتبة الخامات؛ أوامر الشراء غير منفذة" } },
  { n: 18, en: "Inventory & Warehouse", ar: "المخزون والمستودعات", status: "planned", detail: { en: "Not implemented", ar: "غير منفذ" } },
  { n: 19, en: "Manufacturing & Production", ar: "التصنيع والإنتاج", status: "partial", detail: { en: "Release gate (design + deposit) and status only. Missing: work orders, stations", ar: "بوابة الإطلاق (التصميم + العربون) والحالة فقط. ينقص: أوامر العمل والمحطات" } },
  { n: 20, en: "Delivery & Installation", ar: "التوصيل والتركيب", status: "partial", detail: { en: "Project stages & installation date. Missing: crews & route scheduling", ar: "مراحل المشروع وتاريخ التركيب. ينقص: الفرق وجدولة المسارات" } },
  { n: 21, en: "Project & Task Management", ar: "المشاريع والمهام", status: "live", detail: { en: "Projects, Kanban tasks, timeline/events", ar: "المشاريع ولوحة كانبان والخط الزمني" } },
  { n: 22, en: "Customer Portal", ar: "بوابة العملاء", status: "live", detail: { en: "Own quotations, invoices, statement, projects, visits — no internal costs", ar: "عروض وفواتير وكشف حساب ومشاريع وزيارات العميل فقط — بدون التكاليف الداخلية" } },
  { n: 23, en: "Warranty & Maintenance", ar: "الضمان والصيانة", status: "planned", detail: { en: "Not implemented", ar: "غير منفذ" } },
  { n: 24, en: "Notifications & Approvals", ar: "الإشعارات والموافقات", status: "partial", detail: { en: "In-app notifications; approvals via permissions (quote, discount, design, manufacturing). Missing: email/SMS", ar: "إشعارات داخلية؛ موافقات بالصلاحيات. ينقص: البريد والرسائل" } },
  { n: 25, en: "Reports & Analytics", ar: "التقارير والتحليلات", status: "partial", detail: { en: "Dashboard analytics only. Missing: report builder & exports", ar: "تحليلات لوحة التحكم فقط. ينقص: منشئ التقارير والتصدير" } },
  { n: 26, en: "System Settings", ar: "إعدادات النظام", status: "live", detail: { en: "Pricing, VAT, fees, deposit %, policies", ar: "التسعير والضريبة والرسوم ونسبة العربون والسياسات" } },
  { n: 27, en: "Audit Logs", ar: "سجل التدقيق", status: "live", detail: { en: "All writes, logins and financial transactions", ar: "جميع العمليات والدخول والحركات المالية" } },
  { n: 28, en: "AI & Automation Infrastructure", ar: "البنية التحتية للذكاء الاصطناعي والأتمتة", status: "planned", detail: { en: "Not implemented. Pricing intentionally uses no AI", ar: "غير منفذ. التسعير لا يستخدم الذكاء الاصطناعي عمدًا" } },
];
