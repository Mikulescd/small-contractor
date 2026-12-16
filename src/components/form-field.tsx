"use client";

import { useId, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FormFieldProps = ComponentProps<typeof Input> & {
  /** Readable prefix for the element id; a unique suffix is always added. */
  id: string;
  label: string;
  error?: string;
};

/**
 * Label + large input + inline error, wired for screen readers. Use with react-hook-form's register().
 * Ids are made unique per instance: Next.js keeps the previous page mounted (hidden) for instant
 * back navigation, so two forms with a "street" field can be in the DOM at once.
 */
export function FormField({ id: idPrefix, label, error, className, ...props }: FormFieldProps) {
  const id = `${idPrefix}-${useId()}`;
  const errorId = `${id}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn("h-12 px-3", className)}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessage({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg px-3 py-2 text-sm",
        tone === "error" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-foreground",
      )}
    >
      {children}
    </p>
  );
}
