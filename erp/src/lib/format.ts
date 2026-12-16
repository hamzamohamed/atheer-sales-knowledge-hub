import type { Locale } from "./i18n";

export const TIME_ZONE = "Asia/Riyadh";
const nf = (l: Locale) => (l === "ar" ? "ar-SA-u-nu-latn" : "en-SA");

export function money(v: unknown, l: Locale = "ar") {
  const n = Number(v ?? 0);
  return new Intl.NumberFormat(nf(l), { style: "currency", currency: "SAR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}
export function number(v: unknown, l: Locale = "ar", digits = 2) {
  return new Intl.NumberFormat(nf(l), { maximumFractionDigits: digits }).format(Number(v ?? 0));
}
export function date(v: Date | string | null | undefined, l: Locale = "ar") {
  if (!v) return "—";
  return new Intl.DateTimeFormat(nf(l), { timeZone: TIME_ZONE, year: "numeric", month: "short", day: "numeric" }).format(new Date(v));
}
export function dateTime(v: Date | string | null | undefined, l: Locale = "ar") {
  if (!v) return "—";
  return new Intl.DateTimeFormat(nf(l), { timeZone: TIME_ZONE, year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
}
/** "YYYY-MM-DDTHH:mm" in Riyadh time for <input type="datetime-local"> */
export function toRiyadhInput(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
/** Parses a datetime-local value as Riyadh time (UTC+3, no DST). */
export function fromRiyadhInput(s: string) {
  return new Date(`${s}:00+03:00`);
}
