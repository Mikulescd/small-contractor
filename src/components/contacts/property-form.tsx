"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { createProperty, updateProperty } from "@/app/(app)/contacts/actions";
import { ButtonLink } from "@/components/button-link";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { EMPTY_PROPERTY, propertySchema, type PropertyInput } from "@/lib/validation/contact";

type PropertyFormProps = {
  contactId: string;
  propertyId?: string;
  defaultValues?: PropertyInput;
};

export function PropertyForm({ contactId, propertyId, defaultValues }: PropertyFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PropertyInput>({
    resolver: zodResolver(propertySchema),
    defaultValues: defaultValues ?? EMPTY_PROPERTY,
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = propertyId
      ? await updateProperty(contactId, propertyId, values)
      : await createProperty(contactId, values);
    if (result?.error) setFormError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="street" label="Street" autoComplete="address-line1" error={errors.street?.message} {...form.register("street")} />
      <FormField id="city" label="City" autoComplete="address-level2" error={errors.city?.message} {...form.register("city")} />
      <div className="grid grid-cols-2 gap-4">
        <FormField id="state" label="State" autoComplete="address-level1" error={errors.state?.message} {...form.register("state")} />
        <FormField
          id="zip"
          label="ZIP"
          inputMode="numeric"
          autoComplete="postal-code"
          error={errors.zip?.message}
          {...form.register("zip")}
        />
      </div>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : propertyId ? "Save changes" : "Add address"}
      </Button>
      <ButtonLink variant="ghost" size="touch" href={`/contacts/${contactId}`}>
        Cancel
      </ButtonLink>
    </form>
  );
}
