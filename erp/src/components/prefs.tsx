"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages, Moon, Sun } from "lucide-react";
import { setLocaleAction, setThemeAction } from "@/server/auth-actions";
import { Button } from "@/components/ui";

export function Prefs({ locale }: { locale: "ar" | "en" }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={() => start(async () => { await setLocaleAction(locale === "ar" ? "en" : "ar"); router.refresh(); })} aria-label="Language">
        <Languages /> {locale === "ar" ? "English" : "العربية"}
      </Button>
      <Button
        variant="ghost" size="icon" aria-label="Theme"
        onClick={() => {
          const dark = !document.documentElement.classList.contains("dark");
          document.documentElement.classList.toggle("dark", dark);
          start(() => setThemeAction(dark ? "dark" : "light"));
        }}
      >
        <Moon className="dark:hidden" /><Sun className="hidden dark:block" />
      </Button>
    </div>
  );
}
