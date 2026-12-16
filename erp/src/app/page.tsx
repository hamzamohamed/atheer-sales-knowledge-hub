import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

export default async function Home() {
  const u = await getCurrentUser();
  redirect(!u ? "/login" : u.kind === "CUSTOMER" ? "/portal" : "/dashboard");
}
