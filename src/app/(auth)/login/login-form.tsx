"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage } from "@/components/form-field";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";

import { signIn } from "../actions";

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? undefined;
  const confirmFailed = searchParams.get("error") === "confirm";

  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await signIn(values, next);
    if (result && "error" in result) setFormError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {confirmFailed ? (
        <FormMessage tone="error">That link is invalid or has expired. Log in or sign up again.</FormMessage>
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
      <PasswordField
        id="password"
        label="Password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Link
        href="/forgot-password"
        className="-my-2 inline-flex min-h-11 items-center justify-self-start text-sm font-medium underline underline-offset-4"
      >
        Forgot password?
      </Link>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
