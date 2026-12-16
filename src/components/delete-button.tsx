"use client";

import { Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type DeleteButtonProps = {
  /** A server action (usually bound with .bind) that deletes and redirects, or returns an error. */
  action: () => Promise<{ error: string } | undefined>;
  label: string;
  confirmText: string;
};

export function DeleteButton({ action, label, confirmText }: DeleteButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid gap-3">
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="button" variant="destructive" size="touch" onClick={onClick} disabled={pending}>
        <Trash2Icon aria-hidden />
        {pending ? "Deleting…" : label}
      </Button>
    </div>
  );
}
