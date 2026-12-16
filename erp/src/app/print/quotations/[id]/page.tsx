import { BrandLogo } from "@/components/brand";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can, customerScope, PASSWORD_PAGE } from "@/lib/auth/guard";
import { getT } from "@/lib/i18n/server";
import { db, num } from "@/lib/db";
import { date, money } from "@/lib/format";
import { PrintButton } from "./print-button";

export const metadata = { title: "Quotation" };

/** Customer-facing printable quotation (browser "Save as PDF"). Never shows internal costs. */
export default async function PrintQuotation({ params }: { params: Promise<{ id: string }> }) {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.mustChangePassword) redirect(PASSWORD_PAGE);
  const { id } = await params;
  const where =
    u.kind === "CUSTOMER"
      ? { id, customerId: u.customerId ?? "__none__", status: { in: ["SENT", "APPROVED", "REJECTED", "EXPIRED"] as ("SENT" | "APPROVED" | "REJECTED" | "EXPIRED")[] } }
      : can(u, "quotes.read") ? { id, customer: customerScope(u) } : null;
  if (!where) redirect("/forbidden");
  const q = await db.quotation.findFirst({ where, include: { customer: true, items: { orderBy: { sortOrder: "asc" } } } });
  if (!q) notFound();
  const { t, locale } = await getT();
  return (
    <div className="mx-auto max-w-4xl bg-white p-8 text-[13px] text-neutral-900 print:p-0">
      <div className="mb-4 flex justify-end print:hidden"><PrintButton label={t("Print / Save as PDF", "طباعة / حفظ PDF")} /></div>
      <header className="flex items-start justify-between border-b-2 border-[#1f3d72] pb-4">
        <div>
          <BrandLogo className="mb-1 w-56" />
          <h1 className="sr-only">{t("Dokan Moon", "دكان مون")}</h1>
          <p className="text-neutral-500">{t("Kitchens · Wardrobes · Custom furniture", "مطابخ · خزائن · أثاث حسب الطلب")}</p>
        </div>
        <div className="text-end">
          <p className="text-lg font-bold">{q.isPreliminary ? t("Preliminary estimate", "تقدير سعر مبدئي") : t("Quotation", "عرض سعر")}</p>
          <p className="ltr font-mono">{q.number}</p>
          <p>{t("Date", "التاريخ")}: {date(q.createdAt, locale)}</p>
          <p>{t("Valid until", "صالح حتى")}: {date(q.validUntil, locale)}</p>
        </div>
      </header>
      <section className="my-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-neutral-500">{t("Customer", "العميل")}</p>
          <p className="font-bold">{q.customer.name}</p>
          <p className="ltr">{q.customer.phone}</p>
          <p>{[q.customer.city, q.customer.address].filter(Boolean).join(" — ")}</p>
        </div>
        {q.title && <div><p className="text-xs text-neutral-500">{t("Subject", "الموضوع")}</p><p className="font-bold">{q.title}</p></div>}
      </section>
      <table className="w-full border-collapse">
        <thead><tr className="bg-[#1f3d72] text-white">{["#", t("Description", "الوصف"), t("Size (mm)", "المقاس (مم)"), t("Qty", "الكمية"), t("Unit price", "سعر الوحدة"), t("Total", "الإجمالي")].map((h) => <th key={h} className="p-2 text-start">{h}</th>)}</tr></thead>
        <tbody>
          {q.items.map((it, i) => (
            <tr key={it.id} className="border-b">
              <td className="p-2">{i + 1}</td><td className="p-2">{it.description}</td>
              <td className="ltr p-2">{it.width ? `${it.width} × ${it.height} × ${it.depth}` : "—"}</td>
              <td className="p-2">{it.quantity}</td><td className="p-2">{money(it.unitPrice, locale)}</td><td className="p-2 font-semibold">{money(it.lineTotal, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 ms-auto w-72 space-y-1">
        <div className="flex justify-between"><span>{t("Subtotal", "المجموع")}</span><span>{money(q.subtotal, locale)}</span></div>
        {num(q.discountAmount) > 0 && <div className="flex justify-between"><span>{t("Discount", "الخصم")} ({num(q.discountPct)}%)</span><span>− {money(q.discountAmount, locale)}</span></div>}
        <div className="flex justify-between"><span>{t("VAT", "ضريبة القيمة المضافة")} {num(q.vatPct)}%</span><span>{money(q.vatAmount, locale)}</span></div>
        <div className="flex justify-between border-t-2 border-[#1f3d72] pt-1 text-base font-extrabold"><span>{t("Total", "الإجمالي")}</span><span>{money(q.total, locale)}</span></div>
      </div>
      <section className="mt-8 space-y-1 text-xs text-neutral-600">
        {q.isPreliminary && <p className="font-bold text-amber-700">{t("This is a preliminary estimate. The final price is confirmed after the site measurement visit.", "هذا تقدير مبدئي، ويُعتمد السعر النهائي بعد زيارة القياس.")}</p>}
        <p>{t("Payment terms: deposit as per company policy on contract signature; balance before delivery.", "شروط الدفع: دفعة مقدمة حسب سياسة الشركة عند التعاقد، والباقي قبل التسليم.")}</p>
        {q.notes && <p className="whitespace-pre-line">{q.notes}</p>}
      </section>
    </div>
  );
}
