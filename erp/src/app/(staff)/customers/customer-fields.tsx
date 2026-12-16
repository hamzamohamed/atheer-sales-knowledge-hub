import { Field, Input, Select, Textarea } from "@/components/ui";
import { tr, type Locale } from "@/lib/i18n";
import { CUSTOMER_STATUS } from "@/lib/labels";

type C = { name?: string; phone?: string; email?: string | null; city?: string | null; address?: string | null; source?: string | null; status?: string; notes?: string | null; ownerId?: string | null };

export function CustomerFields({ locale, c, owners }: { locale: Locale; c?: C; owners?: { id: string; name: string }[] }) {
  const t = tr(locale);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("Full name", "الاسم الكامل")}><Input name="name" required minLength={2} defaultValue={c?.name} /></Field>
      <Field label={t("Mobile", "الجوال")}><Input name="phone" required dir="ltr" placeholder="+9665XXXXXXXX" defaultValue={c?.phone} /></Field>
      <Field label={t("Email", "البريد الإلكتروني")}><Input name="email" type="email" dir="ltr" defaultValue={c?.email ?? ""} /></Field>
      <Field label={t("City", "المدينة")}><Input name="city" defaultValue={c?.city ?? ""} /></Field>
      <Field label={t("Address", "العنوان")} className="sm:col-span-2"><Input name="address" defaultValue={c?.address ?? ""} /></Field>
      <Field label={t("Lead source", "مصدر العميل")}>
        <Select name="source" defaultValue={c?.source ?? ""}>
          <option value="">—</option>
          {["Instagram", "Snapchat", "TikTok", "Google", "Referral", "Showroom", "WhatsApp", "Other"].map((s) => <option key={s}>{s}</option>)}
        </Select>
      </Field>
      <Field label={t("Status", "الحالة")}>
        <Select name="status" defaultValue={c?.status ?? "LEAD"}>
          {Object.entries(CUSTOMER_STATUS).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}
        </Select>
      </Field>
      {owners && (
        <Field label={t("Account owner", "مسؤول العميل")}>
          <Select name="ownerId" defaultValue={c?.ownerId ?? ""}>
            <option value="">{t("Me", "أنا")}</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label={t("Notes", "ملاحظات")} className="sm:col-span-2"><Textarea name="notes" rows={2} defaultValue={c?.notes ?? ""} /></Field>
    </div>
  );
}
