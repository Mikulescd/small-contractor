"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { PASSWORD_MIN_LENGTH, signupSchema, type SignupInput } from "@/lib/validation/auth";

import { signUp } from "../actions";

export function SignupForm() {
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    const res = await signUp(values);
    if (res && "error" in res) setResult({ tone: "error", text: res.error });
    if (res && "message" in res) setResult({ tone: "success", text: res.message });
  });

  if (result?.tone === "success") {
    return <FormMessage tone="success">{result.text}</FormMessage>;
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField
        id="fullName"
        label="Your name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={errors.password?.message}
        {...form.register("password")}
      />
      {result?.tone === "error" ? <FormMessage tone="error">{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
