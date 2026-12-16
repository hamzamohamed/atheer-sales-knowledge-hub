/**
 * Idempotent seed: roles, departments, demo staff accounts, suppliers, materials
 * (with price history), product templates, settings and demo customers.
 * Demo passwords are for local development only — change them in any shared environment.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_ROLES } from "../src/lib/auth/permissions";
import { DEFAULT_MATERIALS, DEFAULT_PRICING_SETTINGS, DEFAULT_TEMPLATES } from "../src/lib/pricing/default-data";
import { DEFAULT_BUSINESS_SETTINGS } from "../src/lib/finance/rules";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const onVercel = !!process.env.VERCEL;
if (onVercel && (!process.env.SEED_PASSWORD || process.env.SEED_PASSWORD.length < 12))
  throw new Error("On hosted environments SEED_PASSWORD must be set (min. 12 characters); the default demo password is not allowed.");
// Hosted demo accounts share one seed password, so each user must pick their own at first sign-in.
const FORCE_CHANGE = !!process.env.VERCEL || process.env.SEED_FORCE_PASSWORD_CHANGE === "true";
const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "Atheer@2026";

async function main() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);

  for (const r of DEFAULT_ROLES) {
    await db.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, nameAr: r.nameAr, permissions: r.permissions, system: true },
      // Existing roles keep administrator-edited permissions unless SEED_RESET_ROLES=true.
      update: process.env.SEED_RESET_ROLES === "true" ? { name: r.name, nameAr: r.nameAr, permissions: r.permissions, system: true } : { system: true },
    });
  }
  const role = async (key: string) => (await db.role.findUniqueOrThrow({ where: { key } })).id;

  const departments = [
    { code: "MGMT", name: "Executive Management", nameAr: "الإدارة التنفيذية" },
    { code: "SALES", name: "Sales & Design", nameAr: "المبيعات والتصميم" },
    { code: "FIN", name: "Finance", nameAr: "المالية" },
    { code: "OPS", name: "Operations & Production", nameAr: "العمليات والإنتاج" },
    { code: "HR", name: "Human Resources", nameAr: "الموارد البشرية" },
  ];
  for (const d of departments) await db.department.upsert({ where: { code: d.code }, create: d, update: { name: d.name, nameAr: d.nameAr } });
  const dept = async (code: string) => (await db.department.findUniqueOrThrow({ where: { code } })).id;

  const staff = [
    { email: "admin@atheer.local", name: "System Admin", nameAr: "مدير النظام", role: "admin", dept: "MGMT", title: "System Administrator", titleAr: "مدير النظام", manager: null, salary: 0 },
    { email: "ceo@atheer.local", name: "Faisal Al-Harbi", role: "executive", dept: "MGMT", title: "General Manager", titleAr: "المدير العام", manager: null, salary: 35000 },
    { email: "sales.manager@atheer.local", name: "Noura Al-Qahtani", role: "sales_manager", dept: "SALES", title: "Sales Manager", titleAr: "مدير المبيعات", manager: "ceo@atheer.local", salary: 18000 },
    { email: "sales@atheer.local", name: "Omar Al-Zahrani", role: "sales", dept: "SALES", title: "Sales Consultant", titleAr: "مستشار مبيعات", manager: "sales.manager@atheer.local", salary: 9000 },
    { email: "designer@atheer.local", name: "Lama Al-Otaibi", role: "designer", dept: "SALES", title: "Interior Designer", titleAr: "مصممة داخلية", manager: "sales.manager@atheer.local", salary: 11000 },
    { email: "accountant@atheer.local", name: "Khalid Al-Shehri", role: "accountant", dept: "FIN", title: "Accountant", titleAr: "محاسب", manager: "ceo@atheer.local", salary: 10000 },
    { email: "production@atheer.local", name: "Majed Al-Dossary", role: "production", dept: "OPS", title: "Production Manager", titleAr: "مدير الإنتاج", manager: "ceo@atheer.local", salary: 14000 },
    { email: "surveyor@atheer.local", name: "Yousef Al-Malki", role: "surveyor", dept: "OPS", title: "Site Surveyor", titleAr: "فني قياس", manager: "production@atheer.local", salary: 6500 },
    { email: "hr@atheer.local", name: "Reem Al-Ghamdi", role: "hr", dept: "HR", title: "HR Officer", titleAr: "أخصائية موارد بشرية", manager: "ceo@atheer.local", salary: 9500 },
  ];
  let n = 0;
  for (const s of staff) {
    n++;
    const user = await db.user.upsert({
      where: { email: s.email },
      create: { email: s.email, name: s.name, passwordHash: hash, roleId: await role(s.role), mustChangePassword: FORCE_CHANGE },
      update: { roleId: await role(s.role) },
    });
    await db.employee.upsert({
      where: { userId: user.id },
      create: { code: `EMP-SEED-${String(n).padStart(3, "0")}`, userId: user.id, jobTitle: s.title, jobTitleAr: s.titleAr, departmentId: await dept(s.dept), monthlySalary: s.salary, hireDate: new Date("2025-01-01") },
      update: { jobTitle: s.title, jobTitleAr: s.titleAr, departmentId: await dept(s.dept) },
    });
  }
  for (const s of staff) {
    if (!s.manager) continue;
    const emp = await db.employee.findFirstOrThrow({ where: { user: { email: s.email } } });
    const mgr = await db.employee.findFirstOrThrow({ where: { user: { email: s.manager } } });
    await db.employee.update({ where: { id: emp.id }, data: { managerId: mgr.id } });
  }

  const supplierIds: Record<string, string> = {};
  for (const name of [...new Set(DEFAULT_MATERIALS.map((m) => m.supplier!))]) {
    const ex = await db.supplier.findFirst({ where: { name } });
    supplierIds[name] = (ex ?? (await db.supplier.create({ data: { name } }))).id;
  }
  for (const m of DEFAULT_MATERIALS) {
    const { supplier, ...data } = m;
    const existing = await db.material.findUnique({ where: { code: m.code } });
    if (existing) continue; // never overwrite prices that may have been edited
    const created = await db.material.create({ data: { ...data, supplierId: supplierIds[supplier!] } });
    await db.materialPrice.create({ data: { materialId: created.id, price: m.price, note: "Seed price" } });
  }
  for (const t of DEFAULT_TEMPLATES) {
    await db.productTemplate.upsert({ where: { code: t.code }, create: { ...t, rules: t.rules }, update: {} });
  }
  await db.setting.upsert({ where: { key: "pricing" }, create: { key: "pricing", value: DEFAULT_PRICING_SETTINGS }, update: {} });
  await db.setting.upsert({ where: { key: "business" }, create: { key: "business", value: DEFAULT_BUSINESS_SETTINGS }, update: {} });

  const owner = await db.employee.findFirstOrThrow({ where: { user: { email: "sales@atheer.local" } } });
  const customers = [
    { code: "CUS-DEMO-001", name: "عبدالله السبيعي", phone: "0551234567", email: "abdullah@example.com", city: "الرياض", address: "حي النرجس، الرياض", source: "Instagram", status: "LEAD" as const },
    { code: "CUS-DEMO-002", name: "نورة صالح السبيعي", phone: "0559876543", email: "sara@example.com", city: "Riyadh", address: "Al-Malqa, Riyadh", source: "Referral", status: "PROSPECT" as const },
  ];
  for (const c of customers) {
    await db.customer.upsert({ where: { code: c.code }, create: { ...c, ownerId: owner.id }, update: {} });
  }
  const portalCustomer = await db.customer.findUniqueOrThrow({ where: { code: "CUS-DEMO-001" } });
  await db.user.upsert({
    where: { email: "customer@example.com" },
    create: { email: "customer@example.com", name: portalCustomer.name, kind: "CUSTOMER", customerId: portalCustomer.id, passwordHash: hash, mustChangePassword: FORCE_CHANGE },
    update: {},
  });

  console.log(`Seed complete. Staff logins: ${staff.map((s) => s.email).join(", ")}; customer: customer@example.com; password: ${process.env.SEED_PASSWORD ? "[from SEED_PASSWORD]" : DEMO_PASSWORD}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
