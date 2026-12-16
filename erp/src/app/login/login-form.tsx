"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { loginAction } from "@/server/auth-actions";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({ labels }: { labels: { email: string; password: string; submit: string } }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await loginAction(fd);
          if (r.ok) router.replace(r.data!.to);
          else setErr(r.error);
        });
      }}
    >
      <Field label={labels.email}><Input name="email" type="email" autoComplete="username" required dir="ltr" /></Field>
      <Field label={labels.password}><Input name="password" type="password" autoComplete="current-password" required dir="ltr" /></Field>
      {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
      <Button type="submit" disabled={pending} size="lg">{pending ? "…" : labels.submit}</Button>
    </form>
  );
}
