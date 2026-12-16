import Link from "next/link";
import { requireStaffPage, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { PROJECT_STATUS, lbl, tone } from "@/lib/labels";
import { date, money } from "@/lib/format";

export const metadata = { title: "Projects" };
const COLUMNS = ["AWAITING_DEPOSIT", "DESIGN", "READY_FOR_MANUFACTURING", "MANUFACTURING", "DELIVERY", "INSTALLATION", "COMPLETED"] as const;

export default async function ProjectsPage() {
  const u = await requireStaffPage("projects.read");
  const { t, locale } = await getT();
  const projects = await db.project.findMany({
    where: { customer: customerScope(u), status: { not: "CANCELLED" } },
    include: { customer: true, manager: { include: { user: true } }, _count: { select: { tasks: { where: { status: { not: "DONE" } } } } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <PageHeader title={t("Projects pipeline", "مسار المشاريع")} description={t("Projects are created from approved quotations. Manufacturing requires both design approval and the deposit.", "تُنشأ المشاريع من العروض المعتمدة. يتطلب التصنيع اعتماد التصميم وسداد العربون معًا.")} />
      {projects.length === 0 ? <Card><Empty>{t("No projects yet", "لا توجد مشاريع")}</Empty></Card> : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {COLUMNS.map((col) => {
            const items = projects.filter((p) => p.status === col);
            return (
              <div key={col} className="w-64 shrink-0 rounded-lg bg-muted/50 p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-sm font-bold"><span>{lbl(PROJECT_STATUS, col, locale)}</span><Badge>{items.length}</Badge></div>
                <div className="space-y-2">
                  {items.map((p) => (
                    <Link key={p.id} href={`/projects/${p.id}`} className="block rounded-md border bg-card p-3 text-sm shadow-sm hover:border-accent">
                      <div className="ltr text-xs text-muted-foreground">{p.code}</div>
                      <div className="font-semibold">{p.customer.name}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{money(p.contractValue, locale)}</div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <Badge tone={p.designApproved ? "success" : "warning"}>{p.designApproved ? t("Design ✓", "التصميم ✓") : t("Design pending", "التصميم معلق")}</Badge>
                        <span className="text-muted-foreground">{p._count.tasks} {t("open tasks", "مهام مفتوحة")}</span>
                      </div>
                      {p.dueDate && <div className="mt-1 text-xs text-muted-foreground">{t("Due", "التسليم")}: {date(p.dueDate, locale)}</div>}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground"><Badge tone={tone(PROJECT_STATUS, "CANCELLED")}>{lbl(PROJECT_STATUS, "CANCELLED", locale)}</Badge> {t("projects are hidden from the board.", "المشاريع الملغاة مخفية من اللوحة.")}</p>
    </div>
  );
}
