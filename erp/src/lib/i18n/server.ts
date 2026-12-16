import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, THEME_COOKIE, tr, type Locale } from "./index";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return v === "en" ? "en" : "ar";
}
export async function getTheme(): Promise<"light" | "dark"> {
  return (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
}
export async function getT() {
  const locale = await getLocale();
  return { locale, t: tr(locale) };
}
