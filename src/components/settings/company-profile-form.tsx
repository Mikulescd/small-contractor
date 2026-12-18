"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveCompanyProfile } from "@/app/(app)/settings/company-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { companyProfileSchema, type CompanyProfileInput } from "@/lib/validation/company";

export function CompanyProfileForm({ profile }: { profile: CompanyProfileInput }) {
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<CompanyProfileInput>({ resolver: zodResolver(companyProfileSchema), defaultValues: profile });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    const res = await saveCompanyProfile(values);
    setResult(res?.error ? { tone: "error", text: res.error } : { tone: "success", text: "Company profile saved." });
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Company profile" className="grid gap-4">
      <FormField
        id="name"
        label="Company name"
        autoComplete="organization"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <FormField
        id="phone"
        label="Company phone"
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...form.register("phone")}
      />
      <FormField
        id="email"
        label="Company email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save company profile"}
      </Button>
    </form>
  );
}
