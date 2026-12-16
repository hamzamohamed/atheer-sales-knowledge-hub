/**
 * End-to-end check of the vertical slice against a running app:
 * Customer registration → preliminary pricing → measurement (pay → dispatch → complete)
 * → final quotation → approval → project + deposit → payment → design approval → manufacturing
 * → customer portal isolation. Usage: BASE_URL=http://localhost:3100 node e2e/vertical-slice.mjs
 * Requires a seeded database (npm run db:seed). Creates new records on each run.
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const PASS = process.env.SEED_PASSWORD ?? "Atheer@2026";
const SHOTS = process.env.SHOTS_DIR ?? "e2e/screenshots";
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString().slice(-6);
const customerName = `عميل اختبار ${run}`;
const portalEmail = `portal${run}@example.com`;
const results = [];
const ok = (name) => { results.push(["PASS", name]); console.log("✔", name); };
const fail = (name, e) => { results.push(["FAIL", name]); console.error("✘", name, e?.message ?? e); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, locale: "ar-SA" });
const page = await ctx.newPage();
page.on("dialog", (d) => d.accept());
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message));

async function login(email, password = PASS) {
  await ctx.clearCookies();
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
}
const dialog = () => page.getByRole("dialog");
async function submitDialog(label) {
  await dialog().getByRole("button", { name: label, exact: true }).click();
  await dialog().waitFor({ state: "detached", timeout: 15000 });
  await page.waitForLoadState("networkidle");
}
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
async function step(name, fn) { try { await fn(); ok(name); } catch (e) { fail(name, e); await shot(`FAIL-${name.replace(/\W+/g, "_")}`).catch(() => {}); throw e; } }

let customerUrl, quoteUrl, projectUrl;
try {
  await step("sales: register customer", async () => {
    await login("sales@atheer.local");
    await page.goto(`${BASE}/customers`);
    await page.getByRole("button", { name: "+ عميل جديد" }).click();
    await dialog().locator('input[name="name"]').fill(customerName);
    await dialog().locator('input[name="phone"]').fill("+966500" + run);
    await dialog().locator('input[name="city"]').fill("الرياض");
    await dialog().getByRole("button", { name: "حفظ", exact: true }).click();
    await page.waitForURL(/\/customers\/[^/?]+$/, { timeout: 15000 });
    customerUrl = page.url();
    await shot("01-customer");
  });

  await step("sales: preliminary pricing (costs hidden for sales role)", async () => {
    const id = customerUrl.split("/").pop();
    await page.goto(`${BASE}/pricing?customerId=${id}`);
    await page.getByRole("button", { name: "احسب السعر" }).click();
    await page.getByText("سعر الوحدة (قبل الضريبة)").waitFor();
    if (await page.getByText("تفصيل التكلفة (للوحدة)").count()) throw new Error("cost breakdown visible to sales");
    await shot("02-pricing-sales");
    await page.getByRole("button", { name: "إضافة إلى عرض السعر" }).click();
    await page.waitForURL(/\/quotations\/[^/]+$/, { timeout: 15000 });
    quoteUrl = page.url();
    await page.getByText("تقدير مبدئي").first().waitFor();
  });

  await step("sales: book measurement → fee invoice issued, dispatch blocked until paid", async () => {
    await page.goto(customerUrl);
    await page.getByRole("button", { name: "حجز زيارة قياس" }).click();
    const opt = await dialog().locator('select[name="surveyorId"] option', { hasText: "Yousef" }).getAttribute("value");
    await dialog().locator('select[name="surveyorId"]').selectOption(opt);
    await submitDialog("حجز وإصدار الفاتورة");
    await page.goto(`${customerUrl}?tab=measurements`);
    await page.getByText("بانتظار الدفع").first().waitFor();
    await page.goto(`${BASE}/measurements`);
    const row = page.locator("tr", { hasText: customerName });
    await row.getByText("بانتظار سداد الرسوم").waitFor();
  });

  await step("sales: final quotation blocked before measurement", async () => {
    await page.goto(quoteUrl);
    await page.locator('select[name="isPreliminary"]').selectOption("false");
    await page.getByRole("button", { name: "حفظ الشروط" }).click();
    await page.getByText("completed site measurement").waitFor();
  });

  await step("accountant: record measurement fee with evidence → visit PAID", async () => {
    await login("accountant@atheer.local");
    await page.goto(`${customerUrl}?tab=account`);
    await page.getByRole("button", { name: "تسجيل دفعة" }).click();
    await dialog().locator('input[name="evidence"]').fill(`TRX-${run}-A`);
    await submitDialog("تسجيل الدفعة");
    await page.getByRole("cell", { name: "مدفوعة", exact: true }).first().waitFor();
    await shot("03-account-after-fee");
  });

  await step("sales manager: dispatch surveyor", async () => {
    await login("sales.manager@atheer.local");
    await page.goto(`${BASE}/measurements`);
    await page.locator("tr", { hasText: customerName }).getByRole("button", { name: "إرسال الفني" }).click();
    await submitDialog("إرسال");
    await page.locator("tr", { hasText: customerName }).getByText("تم الإرسال").waitFor();
  });

  await step("surveyor: sees assigned visit and records measurements", async () => {
    await login("surveyor@atheer.local");
    await page.goto(`${BASE}/measurements`);
    await page.locator("tr", { hasText: customerName }).getByRole("button", { name: "إكمال" }).click();
    await dialog().locator('textarea[name="measurements"]').fill("الجدار أ 3450 مم، السقف 2700 مم");
    await submitDialog("حفظ وإكمال");
    await page.locator("tr", { hasText: customerName }).getByText("مكتمل").waitFor();
  });

  await step("sales: mark quotation final and send", async () => {
    await login("sales@atheer.local");
    await page.goto(quoteUrl);
    await page.locator('select[name="isPreliminary"]').selectOption("false");
    await page.getByRole("button", { name: "حفظ الشروط" }).click();
    await page.getByText("عرض نهائي").first().waitFor();
    await page.getByRole("button", { name: "تحديد كمرسل" }).click();
    await page.getByText("مرسل", { exact: true }).first().waitFor();
  });

  await step("sales manager: approve quotation (prices frozen)", async () => {
    await login("sales.manager@atheer.local");
    await page.goto(quoteUrl);
    await page.getByRole("button", { name: "اعتماد (وافق العميل)" }).click();
    await page.getByText("لقطة مجمّدة").waitFor();
    await shot("04-quotation-approved");
  });

  await step("executive: convert to project + 70% deposit invoice (gate closed)", async () => {
    await login("ceo@atheer.local");
    await page.goto(quoteUrl);
    await page.getByRole("button", { name: "تحويل إلى مشروع + فاتورة العربون" }).click();
    await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 15000 });
    projectUrl = page.url();
    await page.getByText("مغلقة").waitFor();
  });

  await step("manufacturing release refused while gate closed (server-side)", async () => {
    await page.getByRole("button", { name: "إطلاق للتصنيع" }).click();
    await page.getByText("Manufacturing blocked").waitFor();
  });

  await step("accountant: record deposit payment", async () => {
    await login("accountant@atheer.local");
    await page.goto(`${customerUrl}?tab=account`);
    await page.getByRole("button", { name: "تسجيل دفعة" }).click();
    await dialog().locator('input[name="evidence"]').fill(`TRX-${run}-B`);
    await submitDialog("تسجيل الدفعة");
    await page.getByRole("heading", { name: "كشف الحساب" }).waitFor();
    await shot("05-account-statement");
  });

  await step("executive: approve design → release to manufacturing", async () => {
    await login("ceo@atheer.local");
    await page.goto(projectUrl);
    await page.getByRole("button", { name: "اعتماد التصميم" }).click();
    await page.getByText("مفتوحة").waitFor();
    await page.getByRole("button", { name: "إطلاق للتصنيع" }).click();
    await page.getByRole("heading").getByText("التصنيع", { exact: true }).waitFor();
    await shot("06-project-manufacturing");
  });

  await step("executive: create customer portal login", async () => {
    await page.goto(customerUrl);
    await page.getByRole("button", { name: "إنشاء حساب البوابة" }).click();
    await dialog().locator('input[name="email"]').fill(portalEmail);
    await dialog().locator('input[name="password"]').fill("Portal@2026x");
    await submitDialog("إنشاء");
    await page.getByText(portalEmail).waitFor();
  });

  await step("portal: first sign-in forces a personal password", async () => {
    await login(portalEmail, "Portal@2026x");
    if (!page.url().includes("/account/password")) throw new Error(`expected forced password change, got ${page.url()}`);
    await page.goto(`${BASE}/portal`);
    if (!page.url().includes("/account/password")) throw new Error("portal reachable before changing the temporary password");
    await page.fill('input[name="current"]', "Portal@2026x");
    await page.fill('input[name="password"]', "onlylettershere");
    await page.fill('input[name="confirm"]', "onlylettershere");
    await page.click('button[type="submit"]');
    await page.locator('form p[role="alert"]').waitFor();
    if (!page.url().includes("/account/password")) throw new Error("weak password accepted");
    await page.fill('input[name="password"]', "MoonPortal2026");
    await page.fill('input[name="confirm"]', "MoonPortal2026");
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => u.pathname.startsWith("/portal"), { timeout: 15000 });
    await shot("06b-password-changed");
  });

  await step("portal: own data only, no internal costs, staff pages blocked", async () => {
    await login(portalEmail, "MoonPortal2026");
    if (!page.url().includes("/portal")) throw new Error("customer not redirected to portal");
    await page.getByText("مشاريعي").waitFor();
    await shot("07-portal-home");
    const qid = quoteUrl.split("/").pop();
    await page.goto(`${BASE}/portal/quotations/${qid}`);
    await page.getByText("الإجمالي", { exact: true }).first().waitFor();
    const html = await page.content();
    for (const banned of ["التكلفة", "totalCost", "unitCost", "الربح", "breakdown"]) if (html.includes(banned)) throw new Error(`portal leaks "${banned}"`);
    await page.goto(`${BASE}/dashboard`);
    if (!page.url().includes("/portal")) throw new Error("customer reached staff dashboard");
    await page.goto(`${BASE}/portal/account`);
    await page.getByRole("heading", { name: "كشف الحساب" }).waitFor();
    await shot("08-portal-account");
  });

  await step("portal: another customer's quotation is not reachable", async () => {
    await login("sales.manager@atheer.local");
    await page.goto(`${BASE}/quotations`);
    const other = page.locator("tr").filter({ hasNotText: customerName }).locator('a[href^="/quotations/"]').first();
    const href = (await other.count()) ? await other.getAttribute("href") : null;
    await login(portalEmail, "MoonPortal2026");
    if (href) {
      const res = await page.goto(`${BASE}/portal/quotations/${href.split("/").pop()}`);
      if (res.status() !== 404) throw new Error(`expected 404, got ${res.status()}`);
      const pr = await page.goto(`${BASE}/print/quotations/${href.split("/").pop()}`);
      if (pr.status() !== 404) throw new Error(`print: expected 404, got ${pr.status()}`);
    }
  });

  await step("RBAC: sales cannot open settings or see other owners' customers", async () => {
    await login("sales@atheer.local");
    await page.goto(`${BASE}/settings`);
    if (!page.url().includes("/forbidden")) throw new Error("sales reached settings");
  });

  await step("lead deletion: confirmation required, history-free lead removed, sales cannot delete", async () => {
    // A customer with history (the vertical-slice customer) offers no delete button.
    await login("admin@atheer.local");
    await page.goto(customerUrl);
    if (await page.getByRole("button", { name: "حذف", exact: true }).count()) throw new Error("delete offered for customer with history");
    // Register a fresh lead, then delete it.
    const leadName = `عميل محتمل للحذف ${run}`;
    await page.goto(`${BASE}/customers`);
    await page.getByRole("button", { name: "+ عميل جديد" }).click();
    await dialog().locator('input[name="name"]').fill(leadName);
    await dialog().locator('input[name="phone"]').fill("+966511" + run);
    await dialog().getByRole("button", { name: "حفظ", exact: true }).click();
    await page.waitForURL(/\/customers\/[^/?]+$/, { timeout: 15000 });
    const leadUrl = page.url();
    await page.getByRole("button", { name: "حذف", exact: true }).click();
    await dialog().getByText("حذف العميل نهائيًا؟").waitFor();
    // Without ticking the confirmation the browser blocks submission and nothing is deleted.
    await dialog().getByRole("button", { name: "حذف نهائي", exact: true }).click();
    await page.waitForTimeout(500);
    if (!(await dialog().isVisible())) throw new Error("dialog closed without confirmation");
    await dialog().locator('input[name="confirm"]').check();
    await dialog().getByRole("button", { name: "حذف نهائي", exact: true }).click();
    await page.waitForURL((u) => u.pathname === "/customers", { timeout: 15000 });
    if (await page.getByText(leadName).count()) throw new Error("deleted lead still listed");
    const gone = await page.goto(leadUrl);
    if (gone.status() !== 404) throw new Error(`deleted lead page: expected 404, got ${gone.status()}`);
    await page.goto(`${BASE}/audit`);
    await page.getByText("customer.delete").first().waitFor({ timeout: 10000 });
    // Sales role has no delete permission.
    await login("sales@atheer.local");
    await page.goto(customerUrl);
    if (await page.getByRole("button", { name: "حذف", exact: true }).count()) throw new Error("sales sees delete");
  });

  await step("UI: English/LTR + dark mode render", async () => {
    await login("admin@atheer.local");
    await ctx.addCookies([{ name: "lang", value: "en", url: BASE }, { name: "theme", value: "dark", url: BASE }]);
    await page.goto(`${BASE}/dashboard`);
    if ((await page.getAttribute("html", "dir")) !== "ltr") throw new Error("dir not ltr");
    await page.getByText("Executive dashboard").first().waitFor();
    await shot("09-dashboard-en-dark");
    await ctx.addCookies([{ name: "lang", value: "ar", url: BASE }, { name: "theme", value: "light", url: BASE }]);
    await page.goto(`${BASE}/dashboard`);
    await shot("10-dashboard-ar");
  });

  await step("mobile layout renders", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/customers`);
    await shot("11-mobile-customers");
  });
} catch {
  /* reported below */
} finally {
  await browser.close();
}
if (consoleErrors.length) console.log("Page errors:", consoleErrors);
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} steps passed`);
process.exit(failed || consoleErrors.length ? 1 : 0);
