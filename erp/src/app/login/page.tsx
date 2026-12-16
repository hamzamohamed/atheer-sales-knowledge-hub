import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";
import { Prefs } from "@/components/prefs";
import { BrandLogo, BRAND } from "@/components/brand";

export const metadata = { title: "Login" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.kind === "CUSTOMER" ? "/portal" : "/dashboard");
  const { t, locale } = await getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="brand-gradient relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
        <div className="pointer-events-none absolute -bottom-32 -start-24 size-96 rounded-full bg-[var(--mint)]/25 blur-3xl" />
        <div className="pointer-events-none absolute -top-24 -end-16 size-80 rounded-full bg-[var(--accent)]/30 blur-3xl" />
        <BrandLogo chip className="relative w-72" />
        <div className="relative">
          <h1 className="text-4xl font-extrabold leading-tight text-white">{t("Furniture & interiors, from first call to installation.", "الأثاث والتصميم الداخلي، من أول اتصال حتى التركيب.")}</h1>
          <p className="mt-4 max-w-md text-sm leading-7 text-white/80">{t("CRM, pricing, measurements, quotations, customer accounts and projects in one secure system.", "إدارة العملاء والتسعير والقياسات وعروض الأسعار وحسابات العملاء والمشاريع في نظام واحد آمن.")}</p>
        </div>
        <p className="relative text-xs text-white/60">{t(BRAND.taglineEn, BRAND.taglineAr)} · SAR · Asia/Riyadh</p>
      </div>
      <div className="flex flex-col items-center justify-center p-6">
        <div className="mb-6 self-end"><Prefs locale={locale} /></div>
        <div className="w-full max-w-sm rounded-lg border bg-card p-7 shadow-soft">
          <BrandLogo className="mb-6 w-48 lg:hidden" />
          <h2 className="text-2xl font-extrabold">{t("Sign in", "تسجيل الدخول")}</h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{t("Employees and customers use the same sign-in page.", "يستخدم الموظفون والعملاء نفس صفحة الدخول.")}</p>
          <LoginForm labels={{ email: t("Email", "البريد الإلكتروني"), password: t("Password", "كلمة المرور"), submit: t("Sign in", "دخول") }} />
        </div>
      </div>
    </div>
  );
}
