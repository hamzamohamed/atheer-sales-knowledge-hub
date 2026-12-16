"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeOwnPasswordAction } from "@/server/auth-actions";
import { Button, Field, Input } from "@/components/ui";

type Labels = { current: string; password: string; confirm: string; hint: string; submit: string };

export function ChangePasswordForm({ labels, min }: { labels: Labels; min: number }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await changeOwnPasswordAction(fd);
          if (r.ok) {
            setMsg({ ok: true, text: r.message ?? "" });
            form.reset();
            router.replace(r.data!.to);
            router.refresh();
          } else setMsg({ ok: false, text: r.error });
        });
      }}
    >
      <Field label={labels.current}><Input name="current" type="password" autoComplete="current-password" required dir="ltr" /></Field>
      <Field label={labels.password} hint={labels.hint}><Input name="password" type="password" autoComplete="new-password" required minLength={min} dir="ltr" /></Field>
      <Field label={labels.confirm}><Input name="confirm" type="password" autoComplete="new-password" required minLength={min} dir="ltr" /></Field>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</p>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "…" : labels.submit}</Button>
    </form>
  );
}
