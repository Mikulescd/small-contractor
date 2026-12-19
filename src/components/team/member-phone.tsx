"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PhoneIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveMemberPhone } from "@/app/(app)/team/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { formatPhone, telHref } from "@/lib/contacts/format";
import { memberPhoneSchema, type MemberPhoneInput } from "@/lib/validation/team";

type Props = { membershipId: string; name: string; phone: string | null; canEdit: boolean };

/** A teammate's phone number: tap to call, and edit if it's mine or I manage them. */
export function MemberPhone({ membershipId, name, phone, canEdit }: Props) {
  const [editing, setEditing] = useState(false);
  const tel = telHref(phone);

  if (editing) {
    return <PhoneForm membershipId={membershipId} name={name} phone={phone} onDone={() => setEditing(false)} />;
  }
  if (!tel && !canEdit) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      {tel ? (
        <a href={tel} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
          <PhoneIcon className="size-4" aria-hidden />
          {formatPhone(phone)}
        </a>
      ) : (
        <span className="text-sm text-muted-foreground">No phone number</span>
      )}
      {canEdit ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-label={`${phone ? "Edit" : "Add"} phone for ${name}`}
          onClick={() => setEditing(true)}
        >
          {phone ? "Edit phone" : "Add phone"}
        </Button>
      ) : null}
    </div>
  );
}

function PhoneForm({ membershipId, name, phone, onDone }: Omit<Props, "canEdit"> & { onDone: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<MemberPhoneInput>({
    resolver: zodResolver(memberPhoneSchema),
    defaultValues: { phone: phone ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveMemberPhone(membershipId, values);
    if (result?.error) setFormError(result.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={`Phone for ${name}`} className="grid gap-3">
      <FormField
        id="memberPhone"
        label="Mobile phone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        error={errors.phone?.message}
        {...form.register("phone")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : "Save phone"}
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
