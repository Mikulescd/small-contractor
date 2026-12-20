"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { createJob, updateJob } from "@/app/(app)/jobs/actions";
import { ButtonLink } from "@/components/button-link";
import { FormField, FormMessage } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/lib/auth/types";
import { formatAddress } from "@/lib/contacts/format";
import { JOB_TYPES, JOB_TYPE_LABELS } from "@/lib/jobs/constants";
import { OWNERS_SEND, SENDER_ROLE_LABELS, SENDER_ROLES, senderMembers } from "@/lib/schedule/texts";
import { cn } from "@/lib/utils";
import { jobSchema, type JobInput } from "@/lib/validation/job";

type Property = { id: string; street: string; city: string | null; state: string | null; zip: string | null };
type Member = { userId: string; name: string; role: UserRole };

type JobFormProps = {
  contactName: string;
  properties: Property[];
  members: Member[];
  defaultValues: JobInput;
  jobId?: string;
};

export function JobForm({ contactName, properties, members, defaultValues, jobId }: JobFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<JobInput>({ resolver: zodResolver(jobSchema), defaultValues });
  const { errors, isSubmitting } = form.formState;
  const isInsurance = useWatch({ control: form.control, name: "isInsurance" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = jobId ? await updateJob(jobId, values) : await createJob(values);
    if (result?.error) setFormError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-8">
      <FormSection title="Job">
        <p className="text-sm">
          <span className="text-muted-foreground">Customer: </span>
          <span className="font-medium">{contactName}</span>
        </p>
        <SelectField id="property" label="Address" error={errors.propertyId?.message} {...form.register("propertyId")}>
          <option value="">No address</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {formatAddress(p)}
            </option>
          ))}
        </SelectField>
        <SelectField id="jobType" label="Job type" {...form.register("jobType")}>
          {JOB_TYPES.map((t) => (
            <option key={t} value={t}>
              {JOB_TYPE_LABELS[t]}
            </option>
          ))}
        </SelectField>
        <FormField
          id="title"
          label="Title (optional)"
          placeholder="We'll name it from the job type and address"
          error={errors.title?.message}
          {...form.register("title")}
        />
        <div role="radiogroup" aria-label="Payment type" className="grid grid-cols-2 gap-2">
          {[
            { value: false, label: "Retail" },
            { value: true, label: "Insurance" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={isInsurance === o.value}
              onClick={() => form.setValue("isInsurance", o.value)}
              className={cn(
                "h-12 rounded-lg border text-base font-medium",
                isInsurance === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-background",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <FormField
          id="estimatedValue"
          label="Estimated value ($)"
          inputMode="decimal"
          placeholder="e.g. 14500"
          error={errors.estimatedValue?.message}
          {...form.register("estimatedValue")}
        />
        <SelectField id="owner" label="Sales rep" {...form.register("ownerUserId")}>
          <option value="">Unassigned</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-1 gap-2">
          <SelectField
            id="textSender"
            label="Who texts the sales rep and crew leader"
            error={errors.textSender?.message}
            {...form.register("textSender")}
          >
            <option value="">{OWNERS_SEND}</option>
            {SENDER_ROLES.map((r) => (
              <option key={r} value={`role:${r}`}>
                {SENDER_ROLE_LABELS[r]}
              </option>
            ))}
            {senderMembers(members).map((m) => (
              <option key={m.userId} value={`user:${m.userId}`}>
                {m.name}
              </option>
            ))}
          </SelectField>
          <p className="text-sm text-muted-foreground">They&apos;ll be reminded to text, once reminders start.</p>
        </div>
      </FormSection>

      {isInsurance ? (
        <FormSection title="Insurance claim">
          <FormField id="carrier" label="Insurance carrier" error={errors.insuranceCarrier?.message} {...form.register("insuranceCarrier")} />
          <FormField id="claim" label="Claim number" error={errors.claimNumber?.message} {...form.register("claimNumber")} />
          <FormField id="policy" label="Policy number" error={errors.policyNumber?.message} {...form.register("policyNumber")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="adjusterName" label="Adjuster name" error={errors.adjusterName?.message} {...form.register("adjusterName")} />
            <FormField
              id="adjusterPhone"
              label="Adjuster phone"
              type="tel"
              inputMode="tel"
              error={errors.adjusterPhone?.message}
              {...form.register("adjusterPhone")}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              id="deductible"
              label="Deductible ($)"
              inputMode="decimal"
              error={errors.deductible?.message}
              {...form.register("deductible")}
            />
            <FormField id="dateOfLoss" label="Date of loss" type="date" error={errors.dateOfLoss?.message} {...form.register("dateOfLoss")} />
          </div>
        </FormSection>
      ) : null}

      <div className="grid gap-3">
        {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
        <Button type="submit" size="touch" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : jobId ? "Save changes" : "Create job"}
        </Button>
        <ButtonLink variant="ghost" size="touch" href={jobId ? `/jobs/${jobId}` : "/jobs"}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
