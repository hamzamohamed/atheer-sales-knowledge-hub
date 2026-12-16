import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";
import { Prefs } from "@/components/prefs";

export const metadata = { title: "Login" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.kind === "CUSTOMER" ? "/portal" : "/dashboard");
  const { t, locale } = await getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="text-sm tracking-[0.3em] text-accent">ATHEER · FURNITURE ERP</div>
        <div>
          <h1 className="text-4xl font-extrabold leading-tight text-white">{t("Furniture & interiors, from first call to installation.", "الأثاث والتصميم الداخلي، من أول اتصال حتى التركيب.")}</h1>
          <p className="mt-4 max-w-md text-sm leading-7">{t("CRM, pricing, measurements, quotations, customer accounts and projects in one secure system.", "إدارة العملاء والتسعير والقياسات وعروض الأسعار وحسابات العملاء والمشاريع في نظام واحد آمن.")}</p>
        </div>
        <p className="text-xs opacity-60">SAR · Asia/Riyadh</p>
      </div>
      <div className="flex flex-col items-center justify-center p-6">
        <div className="mb-6 self-end"><Prefs locale={locale} /></div>
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-extrabold">{t("Sign in", "تسجيل الدخول")}</h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{t("Employees and customers use the same sign-in page.", "يستخدم الموظفون والعملاء نفس صفحة الدخول.")}</p>
          <LoginForm labels={{ email: t("Email", "البريد الإلكتروني"), password: t("Password", "كلمة المرور"), submit: t("Sign in", "دخول") }} />
        </div>
      </div>
    </div>
  );
}
