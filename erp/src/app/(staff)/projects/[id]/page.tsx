import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage, can, customerScope } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, Notice, PageHeader, Select } from "@/components/ui";
import { ActionButton, ActionForm } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { advanceProjectAction, approveDesignAction, createTaskAction, moveTaskAction, updateProjectDatesAction } from "@/server/ops-actions";
import { projectGateData } from "@/server/project-service";
import { PRIORITY, PROJECT_STATUS, TASK_STATUS, INVOICE_STATUS, lbl, tone } from "@/lib/labels";
import { date, dateTime, money } from "@/lib/format";
import { cn } from "@/lib/cn";

const FLOW = ["AWAITING_DEPOSIT", "DESIGN", "READY_FOR_MANUFACTURING", "MANUFACTURING", "DELIVERY", "INSTALLATION", "COMPLETED"] as const;
const NEXT: Record<string, "DELIVERY" | "INSTALLATION" | "COMPLETED" | undefined> = { MANUFACTURING: "DELIVERY", DELIVERY: "INSTALLATION", INSTALLATION: "COMPLETED" };
const TASK_COLS = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaffPage("projects.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const p = await db.project.findFirst({
    where: { id, customer: customerScope(u) },
    include: {
      customer: true, quotation: true, manager: { include: { user: true } },
      tasks: { include: { assignee: { include: { user: true } } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      events: { orderBy: { createdAt: "desc" }, take: 50 },
      invoices: { orderBy: { issueDate: "asc" } },
    },
  });
  if (!p) notFound();
  const [{ gate }, employees] = await Promise.all([projectGateData(db, p.id), db.employee.findMany({ include: { user: true }, where: { user: { active: true } } })]);
  const showFinance = can(u, "finance.read");
  const stepIdx = FLOW.indexOf(p.status as (typeof FLOW)[number]);
  const reasonText: Record<string, string> = {
    DESIGN_NOT_APPROVED: t("Design not yet approved", "التصميم غير معتمد بعد"),
    DEPOSIT_NOT_PAID: t("Required deposit not yet collected", "العربون المطلوب لم يُحصَّل بعد"),
  };
  const writable = can(u, "projects.write");

  return (
    <div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2">{p.name} <Badge tone={tone(PROJECT_STATUS, p.status)}>{lbl(PROJECT_STATUS, p.status, locale)}</Badge></span>}
        description={<span><span className="ltr">{p.code}</span> · <Link className="hover:underline" href={`/customers/${p.customerId}`}>{p.customer.name}</Link>{p.quotation && <> · <Link className="ltr hover:underline" href={`/quotations/${p.quotation.id}`}>{p.quotation.number}</Link></>}</span>}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            {!p.designApproved && can(u, "projects.approveDesign") && !["CANCELLED", "COMPLETED"].includes(p.status) && <ActionButton action={approveDesignAction} fields={{ projectId: p.id }} label={t("Approve design", "اعتماد التصميم")} variant="success" confirm={t("Confirm the customer approved the final design?", "تأكيد أن العميل اعتمد التصميم النهائي؟")} />}
            {["AWAITING_DEPOSIT", "DESIGN", "READY_FOR_MANUFACTURING"].includes(p.status) && can(u, "projects.releaseManufacturing") && <ActionButton action={advanceProjectAction} fields={{ projectId: p.id, to: "MANUFACTURING" }} label={t("Release to manufacturing", "إطلاق للتصنيع")} variant="default" />}
            {NEXT[p.status] && writable && <ActionButton action={advanceProjectAction} fields={{ projectId: p.id, to: NEXT[p.status]! }} label={t(`Move to ${NEXT[p.status]!.toLowerCase()}`, `نقل إلى ${lbl(PROJECT_STATUS, NEXT[p.status]!, "ar")}`)} variant="default" />}
            {writable && !["CANCELLED", "COMPLETED"].includes(p.status) && <ActionButton action={advanceProjectAction} fields={{ projectId: p.id, to: "CANCELLED" }} label={t("Cancel project", "إلغاء المشروع")} variant="ghost" confirm={t("Cancel this project?", "إلغاء المشروع؟")} />}
          </div>
        }
      />

      <Card className="mb-4 p-4">
        <ol className="flex flex-wrap gap-2 text-xs">
          {FLOW.map((s, i) => (
            <li key={s} className={cn("flex items-center gap-1 rounded-full border px-3 py-1", i < stepIdx && "border-success/40 bg-success/10 text-success", i === stepIdx && "border-accent bg-accent/15 font-bold")}>
              {i < stepIdx ? "✓" : i + 1}. {lbl(PROJECT_STATUS, s, locale)}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>{t("Manufacturing gate", "بوابة التصنيع")}</CardTitle><Badge tone={gate.allowed ? "success" : "danger"}>{gate.allowed ? t("Open", "مفتوحة") : t("Blocked", "مغلقة")}</Badge></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{p.designApproved ? "✅" : "⛔"} {t("Design approval", "اعتماد التصميم")} {p.designApprovedAt && <span className="text-xs text-muted-foreground">({date(p.designApprovedAt, locale)})</span>}</p>
            <p>{gate.reasons.includes("DEPOSIT_NOT_PAID") ? "⛔" : "✅"} {t("Deposit", "العربون")}{showFinance && <>: {money(gate.paid, locale)} / {money(gate.requiredDeposit, locale)}</>}</p>
            {!gate.allowed && <Notice tone="warning">{gate.reasons.map((r) => reasonText[r] ?? r).join(" · ")}</Notice>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("Details", "التفاصيل")}</CardTitle></CardHeader>
          <CardContent>
            {writable ? (
              <ActionForm action={updateProjectDatesAction} submitLabel={t("Save", "حفظ")} className="space-y-2">
                <input type="hidden" name="projectId" value={p.id} />
                <Field label={t("Project manager", "مدير المشروع")}><Select name="managerId" defaultValue={p.managerId ?? ""}><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.user.name}</option>)}</Select></Field>
                <Field label={t("Delivery due", "موعد التسليم")}><Input type="date" name="dueDate" defaultValue={p.dueDate?.toISOString().slice(0, 10)} /></Field>
                <Field label={t("Installation date", "موعد التركيب")}><Input type="date" name="installationDate" defaultValue={p.installationDate?.toISOString().slice(0, 10)} /></Field>
              </ActionForm>
            ) : (
              <dl className="space-y-1 text-sm"><p>{t("Manager", "المدير")}: {p.manager?.user.name ?? "—"}</p><p>{t("Due", "التسليم")}: {date(p.dueDate, locale)}</p><p>{t("Installation", "التركيب")}: {date(p.installationDate, locale)}</p></dl>
            )}
            {showFinance && <p className="mt-3 text-sm">{t("Contract value", "قيمة العقد")}: <b>{money(p.contractValue, locale)}</b></p>}
          </CardContent>
        </Card>
        {showFinance && (
          <Card>
            <CardHeader><CardTitle>{t("Project invoices", "فواتير المشروع")}</CardTitle><Link href={`/customers/${p.customerId}?tab=account`} className="text-xs text-accent hover:underline">{t("Customer account", "حساب العميل")}</Link></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {p.invoices.length === 0 ? <p className="text-muted-foreground">—</p> : p.invoices.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-2"><span className="ltr text-xs">{i.number}</span><span>{money(i.total, locale)}</span><Badge tone={tone(INVOICE_STATUS, i.status)}>{lbl(INVOICE_STATUS, i.status, locale)}</Badge></div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{t("Tasks", "المهام")}</CardTitle>
          {writable && (
            <FormDialog label={t("+ Task", "+ مهمة")} title={t("New task", "مهمة جديدة")} action={createTaskAction} submitLabel={t("Create", "إنشاء")}>
              <input type="hidden" name="projectId" value={p.id} />
              <Field label={t("Title", "العنوان")}><Input name="title" required minLength={2} /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("Assignee", "المسؤول")}><Select name="assigneeId"><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.user.name}</option>)}</Select></Field>
                <Field label={t("Priority", "الأولوية")}><Select name="priority" defaultValue="MEDIUM">{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select></Field>
                <Field label={t("Due", "الاستحقاق")}><Input type="date" name="dueDate" /></Field>
              </div>
            </FormDialog>
          )}
        </CardHeader>
        <div className="grid gap-3 p-3 md:grid-cols-4">
          {TASK_COLS.map((col, ci) => (
            <div key={col} className="rounded-lg bg-muted/50 p-2">
              <div className="mb-2 flex justify-between px-1 text-sm font-bold"><span>{lbl(TASK_STATUS, col, locale)}</span><Badge>{p.tasks.filter((x) => x.status === col).length}</Badge></div>
              <div className="space-y-2">
                {p.tasks.filter((x) => x.status === col).map((task) => (
                  <div key={task.id} className="rounded-md border bg-card p-2 text-sm">
                    <div className="font-medium">{task.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <Badge tone={tone(PRIORITY, task.priority)}>{lbl(PRIORITY, task.priority, locale)}</Badge>
                      {task.assignee && <span>{task.assignee.user.name}</span>}
                      {task.dueDate && <span>· {date(task.dueDate, locale)}</span>}
                    </div>
                    {writable && (
                      <div className="mt-2 flex justify-between">
                        {ci > 0 ? <ActionButton action={moveTaskAction} fields={{ taskId: task.id, status: TASK_COLS[ci - 1] }} label={locale === "ar" ? "→" : "←"} variant="ghost" /> : <span />}
                        {ci < TASK_COLS.length - 1 && <ActionButton action={moveTaskAction} fields={{ taskId: task.id, status: TASK_COLS[ci + 1] }} label={locale === "ar" ? "←" : "→"} variant="ghost" />}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader><CardTitle>{t("Timeline", "الخط الزمني")}</CardTitle></CardHeader>
        <CardContent>
          <ol className="relative space-y-3 border-s ps-4">
            {p.events.map((e) => (
              <li key={e.id} className="text-sm">
                <span className="absolute -start-1.5 mt-1.5 size-3 rounded-full bg-accent" />
                <p className="font-medium">{e.type === "STATUS" ? e.message.split(" → ").map((x) => lbl(PROJECT_STATUS, x, locale)).join(locale === "ar" ? " ← " : " → ") : e.message}</p>
                <p className="text-xs text-muted-foreground">{dateTime(e.createdAt, locale)} · {e.type}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
