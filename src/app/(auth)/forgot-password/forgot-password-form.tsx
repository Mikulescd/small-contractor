"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validation/auth";

import { requestPasswordReset } from "../actions";

export function ForgotPasswordForm() {
  const linkFailed = useSearchParams().get("error") === "link";
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    const res = await requestPasswordReset(values);
    if (res && "error" in res) setResult({ tone: "error", text: res.error });
    if (res && "message" in res) setResult({ tone: "success", text: res.message });
  });

  if (result?.tone === "success") return <FormMessage tone="success">{result.text}</FormMessage>;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {linkFailed && !result ? (
        <FormMessage tone="error">That reset link is invalid, expired or already used. Request a new one.</FormMessage>
      ) : null}
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      {result ? <FormMessage tone="error">{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Sending…" : "Email me a reset link"}
      </Button>
    </form>
  );
}
