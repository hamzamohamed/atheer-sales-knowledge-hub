import type { Locale } from "./i18n";
import type { Tone } from "@/components/ui";

type L = Record<string, { en: string; ar: string; tone: Tone }>;

export const QUOTE_STATUS: L = {
  DRAFT: { en: "Draft", ar: "مسودة", tone: "default" },
  PRELIMINARY: { en: "Preliminary", ar: "مبدئي", tone: "accent" },
  SENT: { en: "Sent", ar: "مرسل", tone: "primary" },
  APPROVED: { en: "Approved", ar: "معتمد", tone: "success" },
  REJECTED: { en: "Rejected", ar: "مرفوض", tone: "danger" },
  EXPIRED: { en: "Expired", ar: "منتهي", tone: "warning" },
};
export const CUSTOMER_STATUS: L = {
  LEAD: { en: "Lead", ar: "محتمل", tone: "accent" },
  PROSPECT: { en: "Prospect", ar: "مهتم", tone: "primary" },
  ACTIVE: { en: "Active", ar: "نشط", tone: "success" },
  INACTIVE: { en: "Inactive", ar: "غير نشط", tone: "default" },
};
export const MEASUREMENT_STATUS: L = {
  REQUESTED: { en: "Awaiting payment", ar: "بانتظار الدفع", tone: "warning" },
  PAID: { en: "Paid — ready to dispatch", ar: "مدفوع — جاهز للإرسال", tone: "primary" },
  DISPATCHED: { en: "Dispatched", ar: "تم الإرسال", tone: "accent" },
  COMPLETED: { en: "Completed", ar: "مكتمل", tone: "success" },
  CANCELLED: { en: "Cancelled", ar: "ملغي", tone: "danger" },
};
export const INVOICE_STATUS: L = {
  ISSUED: { en: "Unpaid", ar: "غير مدفوعة", tone: "warning" },
  PARTIALLY_PAID: { en: "Partially paid", ar: "مدفوعة جزئيًا", tone: "accent" },
  PAID: { en: "Paid", ar: "مدفوعة", tone: "success" },
  VOID: { en: "Void", ar: "ملغاة", tone: "danger" },
};
export const INVOICE_TYPE: L = {
  MEASUREMENT: { en: "Measurement fee", ar: "رسوم قياس", tone: "default" },
  DEPOSIT: { en: "Deposit", ar: "دفعة مقدمة", tone: "primary" },
  PROGRESS: { en: "Progress", ar: "دفعة مرحلية", tone: "accent" },
  FINAL: { en: "Final", ar: "نهائية", tone: "success" },
  OTHER: { en: "Other", ar: "أخرى", tone: "default" },
};
export const PROJECT_STATUS: L = {
  DESIGN: { en: "Design", ar: "التصميم", tone: "accent" },
  AWAITING_DEPOSIT: { en: "Awaiting deposit", ar: "بانتظار العربون", tone: "warning" },
  READY_FOR_MANUFACTURING: { en: "Ready for production", ar: "جاهز للتصنيع", tone: "primary" },
  MANUFACTURING: { en: "Manufacturing", ar: "التصنيع", tone: "primary" },
  DELIVERY: { en: "Delivery", ar: "التوصيل", tone: "accent" },
  INSTALLATION: { en: "Installation", ar: "التركيب", tone: "accent" },
  COMPLETED: { en: "Completed", ar: "مكتمل", tone: "success" },
  CANCELLED: { en: "Cancelled", ar: "ملغي", tone: "danger" },
};
export const TASK_STATUS: L = {
  TODO: { en: "To do", ar: "قيد الانتظار", tone: "default" },
  IN_PROGRESS: { en: "In progress", ar: "قيد التنفيذ", tone: "primary" },
  REVIEW: { en: "Review", ar: "مراجعة", tone: "accent" },
  DONE: { en: "Done", ar: "منجز", tone: "success" },
};
export const PRIORITY: L = {
  LOW: { en: "Low", ar: "منخفضة", tone: "default" },
  MEDIUM: { en: "Medium", ar: "متوسطة", tone: "primary" },
  HIGH: { en: "High", ar: "عالية", tone: "warning" },
  URGENT: { en: "Urgent", ar: "عاجلة", tone: "danger" },
};
export const METHOD: L = {
  CASH: { en: "Cash", ar: "نقدًا", tone: "default" },
  BANK_TRANSFER: { en: "Bank transfer", ar: "تحويل بنكي", tone: "default" },
  CARD: { en: "Card", ar: "بطاقة", tone: "default" },
  MADA: { en: "mada", ar: "مدى", tone: "default" },
  OTHER: { en: "Other", ar: "أخرى", tone: "default" },
};
export const MATERIAL_CATEGORY: L = {
  BOARD: { en: "Board", ar: "ألواح", tone: "primary" },
  EDGE_BANDING: { en: "Edge banding", ar: "شريط حافة", tone: "accent" },
  HARDWARE: { en: "Hardware", ar: "إكسسوارات معدنية", tone: "default" },
  ACCESSORY: { en: "Accessory", ar: "ملحقات", tone: "default" },
  FINISH: { en: "Finish", ar: "تشطيب", tone: "default" },
};
export const UNIT: L = {
  SHEET: { en: "sheet", ar: "لوح", tone: "default" },
  METER: { en: "m", ar: "م", tone: "default" },
  PIECE: { en: "pc", ar: "قطعة", tone: "default" },
  SQM: { en: "m²", ar: "م²", tone: "default" },
};

export const lbl = (map: L, key: string, l: Locale) => (map[key] ? map[key][l] : key);
export const tone = (map: L, key: string): Tone => map[key]?.tone ?? "default";
