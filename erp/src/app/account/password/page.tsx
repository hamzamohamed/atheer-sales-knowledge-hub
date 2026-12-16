import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { PASSWORD_MIN } from "@/lib/auth/password-policy";
import { BrandLogo } from "@/components/brand";
import { Prefs } from "@/components/prefs";
import { Notice } from "@/components/ui";
import { logoutAction } from "@/server/auth-actions";
import { ChangePasswordForm } from "./change-password-form";

export const metadata = { title: "Change password" };

/** Lives outside the staff and portal layouts so a forced change cannot loop through their guards. */
export default async function ChangePasswordPage() {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  const { t, locale } = await getT();
  const home = u.kind === "CUSTOMER" ? "/portal" : "/dashboard";
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Prefs locale={locale} />
        {u.mustChangePassword ? (
          <form action={logoutAction}><button className="text-sm text-muted-foreground hover:underline">{t("Sign out", "تسجيل الخروج")}</button></form>
        ) : (
          <Link href={home} className="text-sm text-accent hover:underline">{t("Back", "رجوع")}</Link>
        )}
      </div>
      <div className="w-full max-w-md rounded-lg border bg-card p-7 shadow-soft">
        <BrandLogo className="mb-6 w-44" />
        <h1 className="text-2xl font-extrabold">{t("Change password", "تغيير كلمة المرور")}</h1>
        <p className="mt-1 mb-5 text-sm text-muted-foreground"><span className="ltr">{u.email}</span></p>
        {u.mustChangePassword && (
          <Notice tone="info" className="mb-5">
            {t("Your password was set by an administrator. Choose your own password to continue.", "كلمة مرورك الحالية عيّنها المسؤول. اختر كلمة مرور خاصة بك للمتابعة.")}
          </Notice>
        )}
        <ChangePasswordForm
          labels={{
            current: t("Current password", "كلمة المرور الحالية"),
            password: t("New password", "كلمة المرور الجديدة"),
            confirm: t("Confirm new password", "تأكيد كلمة المرور الجديدة"),
            hint: t(`At least ${PASSWORD_MIN} characters, with letters and numbers. Other devices will be signed out.`, `${PASSWORD_MIN} أحرف على الأقل، تجمع بين الحروف والأرقام. سيتم تسجيل خروج الأجهزة الأخرى.`),
            submit: t("Save password", "حفظ كلمة المرور"),
          }}
          min={PASSWORD_MIN}
        />
      </div>
    </div>
  );
}
