"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { createInvite } from "@/app/(app)/team/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { ROLE_HINTS, ROLE_LABELS } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import type { SalesTier } from "@/lib/sales/queries";
import { tierLabel } from "@/lib/sales/rates";
import { inviteSchema, type InviteInput } from "@/lib/validation/team";

import { InviteLinkBox } from "./invite-link-box";

export function InviteForm({ roles, tiers }: { roles: UserRole[]; tiers: SalesTier[] }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ link: string; email: string; warning?: string } | null>(null);
  const form = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", phone: "", role: "crew", tierId: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await createInvite(values);
    if (!("error" in result)) setCreated(result);
    else if (result.field) form.setError(result.field, { message: result.error }, { shouldFocus: true });
    else setFormError(result.error);
  });

  if (created) {
    return (
      <div className="grid gap-3">
        <InviteLinkBox link={created.link} email={created.email} />
        {created.warning ? <FormMessage tone="error">{created.warning}</FormMessage> : null}
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={() => {
            setCreated(null);
            form.reset({ email: "", phone: "", role: form.getValues("role"), tierId: "" });
          }}
        >
          Invite someone else
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField
        id="inviteEmail"
        label="Their email"
        type="email"
        autoComplete="off"
        inputMode="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <FormField
        id="invitePhone"
        label="Their mobile phone (optional)"
        type="tel"
        autoComplete="off"
        inputMode="tel"
        error={errors.phone?.message}
        {...form.register("phone")}
      />
      <SelectField id="inviteRole" label="Role" error={errors.role?.message} {...form.register("role")}>
        {roles.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]} — {ROLE_HINTS[r]}
          </option>
        ))}
      </SelectField>
      {role === "sales" && tiers.length > 0 ? (
        <SelectField id="inviteTier" label="Sales tier" {...form.register("tierId")}>
          <option value="">Choose later</option>
          {tiers.map((t) => (
            <option key={t.id} value={t.id}>
              {tierLabel(t)}
            </option>
          ))}
        </SelectField>
      ) : null}
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        <UserPlusIcon aria-hidden />
        {isSubmitting ? "Creating link…" : "Create invite link"}
      </Button>
    </form>
  );
}
