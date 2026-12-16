import Image from "next/image";
import { cn } from "@/lib/cn";

export const BRAND = { ar: "دكان مون", en: "Dokan Moon", taglineAr: "ذوقك يسكُن هنا", taglineEn: "Your taste lives here" };

/** Full logo. On dark surfaces it sits on a white chip so the green and brown keep their contrast. */
export function BrandLogo({ className, chip }: { className?: string; chip?: boolean }) {
  const img = <Image src="/brand/logo.png" alt={`${BRAND.ar} · ${BRAND.en}`} width={900} height={278} priority className={cn("h-auto w-full", !chip && className)} />;
  if (!chip) return img;
  return <div className={cn("rounded-2xl bg-white px-3 py-2 shadow-soft", className)}>{img}</div>;
}

export function BrandMark({ className }: { className?: string }) {
  return <Image src="/brand/mark.png" alt={BRAND.ar} width={256} height={256} className={className} />;
}
