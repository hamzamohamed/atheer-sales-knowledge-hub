"use client";
import * as React from "react";
import { Dialog } from "@/components/ui/dialog";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/server-utils";

/** Button that opens a dialog containing a server-action form; closes on success. */
export function FormDialog({
  label, title, description, action, submitLabel, children, wide, variant = "default", size = "sm", redirectTo, submitVariant,
}: {
  label: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  submitLabel: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  redirectTo?: string;
  submitVariant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      wide={wide}
      title={title}
      description={description}
      trigger={<Button variant={variant} size={size}>{label}</Button>}
    >
      <ActionForm
        action={action}
        submitLabel={submitLabel}
        onSuccess={() => setOpen(false)}
        redirectTo={redirectTo}
        variant={submitVariant}
        className="space-y-3"
      >
        {children}
      </ActionForm>
    </Dialog>
  );
}
