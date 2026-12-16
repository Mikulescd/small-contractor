"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { onboardingSchema, type OnboardingInput } from "@/lib/validation/auth";

import { createCompany } from "./actions";

export function OnboardingForm({ defaultFullName }: { defaultFullName: string }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { companyName: "", fullName: defaultFullName },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await createCompany(values);
    if (result?.error) setFormError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField
        id="companyName"
        label="Company name"
        autoComplete="organization"
        placeholder="e.g. Summit Roofing"
        error={errors.companyName?.message}
        {...form.register("companyName")}
      />
      <FormField
        id="fullName"
        label="Your name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Creating company…" : "Create company"}
      </Button>
    </form>
  );
}
