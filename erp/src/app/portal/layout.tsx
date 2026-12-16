import Link from "next/link";
import { KeyRound, LogOut } from "lucide-react";
import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { Prefs } from "@/components/prefs";
import { BrandLogo } from "@/components/brand";
import { logoutAction } from "@/server/auth-actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  const links = [["/portal", t("Overview", "الرئيسية")], ["/portal/quotations", t("Quotations", "عروض الأسعار")], ["/portal/account", t("My account", "حسابي المالي")]];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link href="/portal" className="flex items-center gap-3"><BrandLogo className="h-9 w-auto" /><span className="hidden text-xs font-semibold text-muted-foreground md:inline">{t("Customer portal", "بوابة العملاء")}</span></Link>
          <nav className="hidden gap-1 sm:flex">{links.map(([h, l]) => <Link key={h} href={h} className="rounded-full px-3.5 py-1.5 text-sm hover:bg-muted">{l}</Link>)}</nav>
          <div className="ms-auto flex items-center gap-2">
            <Prefs locale={locale} />
            <span className="hidden text-sm font-semibold sm:inline">{u.name}</span>
            <Link href="/account/password" className="flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label={t("Change password", "تغيير كلمة المرور")} title={t("Change password", "تغيير كلمة المرور")}><KeyRound className="size-4" /></Link>
            <form action={logoutAction}><button className="flex size-9 items-center justify-center rounded-md hover:bg-muted" aria-label={t("Sign out", "خروج")}><LogOut className="size-4 rtl:rotate-180" /></button></form>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 sm:hidden">{links.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded-full bg-muted px-3 py-1 text-sm">{l}</Link>)}</nav>
      </header>
      <main className="mx-auto max-w-5xl p-4 lg:p-6">{children}</main>
    </div>
  );
}
