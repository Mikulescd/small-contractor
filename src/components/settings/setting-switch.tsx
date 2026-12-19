"use client";

import { useState, useTransition } from "react";

import { FormMessage } from "@/components/form-field";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  /** Spoken name, when the label alone isn't enough. */
  accessibleLabel?: string;
  on: boolean;
  disabled?: boolean;
  /** Saves the new value. */
  onChange: (next: boolean) => Promise<{ error: string } | undefined>;
};

/** A whole-row on/off switch (48px tall) that saves right away. */
export function SettingSwitch({ label, accessibleLabel, on, disabled = false, onChange }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await onChange(!on);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={accessibleLabel ?? label}
        disabled={disabled || pending}
        onClick={toggle}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span>{label}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-muted-foreground">{on ? "On" : "Off"}</span>
          <span
            aria-hidden
            className={cn(
              "flex h-7 w-12 items-center rounded-full p-0.5 transition-colors",
              on ? "bg-primary" : "bg-muted-foreground/40",
              (disabled || pending) && "opacity-50",
            )}
          >
            <span className={cn("size-6 rounded-full bg-background transition-transform", on && "translate-x-5")} />
          </span>
        </span>
      </button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
