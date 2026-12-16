"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { createContact, updateContact } from "@/app/(app)/contacts/actions";
import { ButtonLink } from "@/components/button-link";
import { FormField, FormMessage } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  EMPTY_CONTACT,
  EMPTY_PROPERTY,
  SUGGESTED_SOURCES,
  newContactSchema,
  type ContactInput,
  type NewContactInput,
} from "@/lib/validation/contact";

type ContactFormProps =
  | { mode: "create" }
  | { mode: "edit"; contactId: string; defaultValues: ContactInput };

export function ContactForm(props: ContactFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NewContactInput>({
    resolver: zodResolver(newContactSchema),
    defaultValues: {
      contact: props.mode === "edit" ? props.defaultValues : EMPTY_CONTACT,
      address: EMPTY_PROPERTY,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const kind = useWatch({ control: form.control, name: "contact.kind" });
  const e = errors.contact;
  const uid = useId();
  const notesId = `notes-${uid}`;
  const sourcesId = `lead-sources-${uid}`;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result =
      props.mode === "create" ? await createContact(values) : await updateContact(props.contactId, values.contact);
    if (result?.error) setFormError(result.error);
  });

  const cancelHref = props.mode === "edit" ? `/contacts/${props.contactId}` : "/contacts";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-8">
      <FormSection title="Contact">
        <div role="radiogroup" aria-label="Contact type" className="grid grid-cols-2 gap-2">
          {(["person", "business"] as const).map((k) => (
            <label
              key={k}
              className={cn(
                "flex h-12 cursor-pointer items-center justify-center rounded-lg border text-base font-medium",
                kind === k ? "border-primary bg-primary text-primary-foreground" : "bg-background",
              )}
            >
              <input type="radio" value={k} className="sr-only" {...form.register("contact.kind")} />
              {k === "person" ? "Person" : "Business"}
            </label>
          ))}
        </div>

        {kind === "business" ? (
          <FormField
            id="businessName"
            label="Business name"
            autoComplete="organization"
            error={e?.businessName?.message}
            {...form.register("contact.businessName")}
          />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="firstName"
            label={kind === "business" ? "Contact first name" : "First name"}
            autoComplete="given-name"
            error={e?.firstName?.message}
            {...form.register("contact.firstName")}
          />
          <FormField
            id="lastName"
            label={kind === "business" ? "Contact last name" : "Last name"}
            autoComplete="family-name"
            error={e?.lastName?.message}
            {...form.register("contact.lastName")}
          />
        </div>
        <FormField
          id="phone"
          label="Phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          error={e?.phone?.message}
          {...form.register("contact.phone")}
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          error={e?.email?.message}
          {...form.register("contact.email")}
        />
        <FormField
          id="source"
          label="Lead source"
          list={sourcesId}
          placeholder="e.g. Referral"
          error={e?.source?.message}
          {...form.register("contact.source")}
        />
        <datalist id={sourcesId}>
          {SUGGESTED_SOURCES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <div className="grid gap-2">
          <Label htmlFor={notesId}>Notes</Label>
          <Textarea
            id={notesId}
            rows={3}
            className="min-h-24 px-3"
            aria-invalid={e?.notes ? true : undefined}
            {...form.register("contact.notes")}
          />
          {e?.notes ? <p className="text-sm text-destructive">{e.notes.message}</p> : null}
        </div>
      </FormSection>

      {props.mode === "create" ? (
        <FormSection title="Address (optional)">
          <FormField
            id="street"
            label="Street"
            autoComplete="address-line1"
            error={errors.address?.street?.message}
            {...form.register("address.street")}
          />
          <FormField
            id="city"
            label="City"
            autoComplete="address-level2"
            error={errors.address?.city?.message}
            {...form.register("address.city")}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormField
              id="state"
              label="State"
              autoComplete="address-level1"
              error={errors.address?.state?.message}
              {...form.register("address.state")}
            />
            <FormField
              id="zip"
              label="ZIP"
              inputMode="numeric"
              autoComplete="postal-code"
              error={errors.address?.zip?.message}
              {...form.register("address.zip")}
            />
          </div>
        </FormSection>
      ) : null}

      <div className="grid gap-3">
        {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
        <Button type="submit" size="touch" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : props.mode === "create" ? "Save contact" : "Save changes"}
        </Button>
        <ButtonLink variant="ghost" size="touch" href={cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
