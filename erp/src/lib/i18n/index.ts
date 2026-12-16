export type Locale = "ar" | "en";
export const LOCALES: Locale[] = ["ar", "en"];
export const LOCALE_COOKIE = "lang";
export const THEME_COOKIE = "theme";

export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

/** Inline bilingual helper: tr(locale)("Customers", "العملاء"). */
export const tr = (l: Locale) => (en: string, ar: string) => (l === "ar" ? ar : en);
