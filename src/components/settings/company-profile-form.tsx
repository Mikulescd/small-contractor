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
      <p className="-mt-2 text-sm text-muted-foreground">The name your team sees in the app.</p>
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
      <fieldset className="grid gap-4 border-t pt-4">
        <legend className="pt-4 font-semibold">For contracts and documents</legend>
        <FormField
          id="legalName"
          label="Legal name"
          placeholder="Leave blank to use the company name"
          error={errors.legalName?.message}
          {...form.register("legalName")}
        />
        <FormField
          id="address"
          label="Company address"
          autoComplete="street-address"
          error={errors.address?.message}
          {...form.register("address")}
        />
        <FormField
          id="licenseNumber"
          label="License number"
          error={errors.licenseNumber?.message}
          {...form.register("licenseNumber")}
        />
        <FormField
          id="warrantyUrl"
          label="Warranty web address"
          type="url"
          inputMode="url"
          placeholder="https://"
          error={errors.warrantyUrl?.message}
          {...form.register("warrantyUrl")}
        />
        <p className="-mt-2 text-sm text-muted-foreground">
          Leave blank to use your own warranty page, set up below.
        </p>
      </fieldset>
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save company profile"}
      </Button>
    </form>
  );
}
