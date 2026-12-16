import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireCustomerPage } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { Prefs } from "@/components/prefs";
import { logoutAction } from "@/server/auth-actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await requireCustomerPage();
  const { t, locale } = await getT();
  const links = [["/portal", t("Overview", "الرئيسية")], ["/portal/quotations", t("Quotations", "عروض الأسعار")], ["/portal/account", t("My account", "حسابي المالي")]];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link href="/portal" className="font-extrabold text-primary">{t("ATHEER · Customer portal", "أثير · بوابة العملاء")}</Link>
          <nav className="hidden gap-1 sm:flex">{links.map(([h, l]) => <Link key={h} href={h} className="rounded-md px-3 py-1.5 text-sm hover:bg-muted">{l}</Link>)}</nav>
          <div className="ms-auto flex items-center gap-2">
            <Prefs locale={locale} />
            <span className="hidden text-sm font-semibold sm:inline">{u.name}</span>
            <form action={logoutAction}><button className="flex size-9 items-center justify-center rounded-md hover:bg-muted" aria-label={t("Sign out", "خروج")}><LogOut className="size-4 rtl:rotate-180" /></button></form>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 sm:hidden">{links.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded-md bg-muted px-3 py-1 text-sm">{l}</Link>)}</nav>
      </header>
      <main className="mx-auto max-w-5xl p-4 lg:p-6">{children}</main>
    </div>
  );
}
