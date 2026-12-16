"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/server-utils";

type Action = (fd: FormData) => Promise<ActionResult<unknown>>;

/**
 * Form wrapper for server actions: shows pending state, errors and success messages,
 * refreshes server components after success and optionally redirects / closes a dialog.
 */
export function ActionForm({
  action, children, submitLabel, className, onSuccess, redirectTo, confirm, variant, resetOnSuccess,
}: {
  action: Action;
  children?: React.ReactNode;
  submitLabel: React.ReactNode;
  className?: string;
  onSuccess?: (data: unknown) => void;
  /** Path to open on success; ":key" segments are filled from the action's result data (serializable, unlike a callback). */
  redirectTo?: string;
  confirm?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  resetOnSuccess?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const res = await action(fd);
          if (res.ok) {
            setMsg(res.message ? { ok: true, text: res.message } : null);
            if (resetOnSuccess) form.reset();
            onSuccess?.(res.data);
            const data = (res.data ?? {}) as Record<string, unknown>;
            const to = redirectTo?.replace(/:([a-zA-Z]+)/g, (_, k: string) => encodeURIComponent(String(data[k] ?? "")));
            if (to) router.push(to);
            else router.refresh();
          } else {
            setMsg({ ok: false, text: res.error });
          }
        });
      }}
    >
      {children}
      {msg && (
        <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-success" : "text-destructive"}`}>
          {msg.text}
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <Button type="submit" disabled={pending} variant={variant}>
          {pending ? "…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Single-button action (e.g. "Approve"). */
export function ActionButton({
  action, label, confirm, variant = "outline", size = "sm", fields,
}: {
  action: Action;
  label: React.ReactNode;
  confirm?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  fields?: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [err, setErr] = React.useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          const fd = new FormData();
          for (const [k, v] of Object.entries(fields ?? {})) fd.set(k, v);
          start(async () => {
            const res = await action(fd);
            if (res.ok) { setErr(null); router.refresh(); } else setErr(res.error);
          });
        }}
      >
        {pending ? "…" : label}
      </Button>
      {err && <span className="max-w-xs text-xs text-destructive">{err}</span>}
    </span>
  );
}
