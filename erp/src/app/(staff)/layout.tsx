import Link from "next/link";
import { Bell, KeyRound, LogOut } from "lucide-react";
import { requireStaffPage, can } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { NAV } from "@/lib/nav";
import { Sidebar } from "@/components/sidebar";
import { Prefs } from "@/components/prefs";
import { db } from "@/lib/db";
import { logoutAction, markNotificationsReadAction } from "@/server/auth-actions";
import { dateTime } from "@/lib/format";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaffPage();
  const { t, locale } = await getT();
  const notifications = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 });
  const unread = notifications.filter((n) => !n.read).length;
  const items = NAV.filter((n) => !n.permission || can(user, n.permission)).map((n) => ({
    href: n.href, label: locale === "ar" ? n.ar : n.en, icon: n.icon, section: n.section,
    badge: n.status === "partial" ? t("partial", "جزئي") : undefined,
  }));
  const sections = { main: t("Overview", "نظرة عامة"), sales: t("Sales & pricing", "المبيعات والتسعير"), ops: t("Operations", "العمليات"), people: t("People", "الموارد البشرية"), admin: t("Administration", "الإدارة") };
  return (
    <div className="flex min-h-screen">
      <Sidebar items={items} sections={sections} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-end gap-2 border-b bg-card/80 px-4 backdrop-blur-md no-print">
          <Prefs locale={locale} />
          <details className="relative">
            <summary className="relative flex size-9 cursor-pointer list-none items-center justify-center rounded-md hover:bg-muted" aria-label={t("Notifications", "الإشعارات")}>
              <Bell className="size-4" />
              {unread > 0 && <span className="absolute -top-0.5 grid size-4 place-items-center rounded-full bg-destructive text-[10px] text-white ltr:-right-0.5 rtl:-left-0.5">{unread}</span>}
            </summary>
            <div className="absolute z-30 mt-2 w-80 rounded-lg border bg-card p-2 shadow-xl ltr:right-0 rtl:left-0">
              <div className="flex items-center justify-between px-2 py-1">
                <p className="text-sm font-bold">{t("Notifications", "الإشعارات")}</p>
                {unread > 0 && (
                  <form action={markNotificationsReadAction}>
                    <button className="text-xs text-accent hover:underline">{t("Mark all read", "تعليم الكل كمقروء")}</button>
                  </form>
                )}
              </div>
              {notifications.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted-foreground">{t("No notifications", "لا توجد إشعارات")}</p>}
              {notifications.map((n) => (
                <Link key={n.id} href={n.link ?? "#"} className={`block rounded-md px-2 py-2 text-sm hover:bg-muted ${n.read ? "opacity-60" : ""}`}>
                  <p className="font-semibold">{n.title}</p>
                  {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
                  <p className="text-[10px] text-muted-foreground">{dateTime(n.createdAt, locale)}</p>
                </Link>
              ))}
            </div>
          </details>
          <div className="hidden text-end sm:block">
            <p className="text-sm font-semibold leading-tight">{user.name}</p>
            <p className="text-[11px] text-muted-foreground">{user.roleName}</p>
          </div>
          <Link href="/account/password" className="flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label={t("Change password", "تغيير كلمة المرور")} title={t("Change password", "تغيير كلمة المرور")}>
            <KeyRound className="size-4" />
          </Link>
          <form action={logoutAction}>
            <button className="flex size-9 items-center justify-center rounded-md hover:bg-muted" aria-label={t("Sign out", "خروج")} title={t("Sign out", "خروج")}>
              <LogOut className="size-4 rtl:rotate-180" />
            </button>
          </form>
        </header>
        <main className="flex-1 p-4 pt-16 lg:p-6 lg:pt-6">{children}</main>
      </div>
    </div>
  );
}
