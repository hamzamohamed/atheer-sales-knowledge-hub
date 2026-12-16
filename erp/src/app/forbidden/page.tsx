import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Button, Card } from "@/components/ui";

export default async function Forbidden() {
  const { t } = await getT();
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <Card className="max-w-md p-8 text-center">
        <p className="text-4xl font-extrabold text-destructive">403</p>
        <h1 className="mt-2 text-lg font-bold">{t("You don't have permission to open this page", "ليست لديك صلاحية لفتح هذه الصفحة")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("Ask an administrator to grant the required permission.", "اطلب من مدير النظام منحك الصلاحية المطلوبة.")}</p>
        <Button asChild className="mt-5"><Link href="/">{t("Back", "رجوع")}</Link></Button>
      </Card>
    </div>
  );
}
