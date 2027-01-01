"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveMemberJobTitle } from "@/app/(app)/team/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { memberJobTitleSchema, type MemberJobTitleInput } from "@/lib/validation/team";

type Props = { membershipId: string; name: string; jobTitle: string | null };

/** For owners and admins: the title printed when this person signs a contract for the company. */
export function MemberJobTitle({ membershipId, name, jobTitle }: Props) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return <TitleForm membershipId={membershipId} name={name} jobTitle={jobTitle} onDone={() => setEditing(false)} />;
  }
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-muted-foreground">{jobTitle ? "Job title for documents" : "No job title"}</span>
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-label={`${jobTitle ? "Edit" : "Add"} job title for ${name}`}
        onClick={() => setEditing(true)}
      >
        {jobTitle ? "Edit title" : "Add title"}
      </Button>
    </div>
  );
}

function TitleForm({ membershipId, name, jobTitle, onDone }: Props & { onDone: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<MemberJobTitleInput>({
    resolver: zodResolver(memberJobTitleSchema),
    defaultValues: { jobTitle: jobTitle ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveMemberJobTitle(membershipId, values);
    if (result?.error) setFormError(result.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={`Job title for ${name}`} className="grid gap-3">
      <FormField
        id="memberJobTitle"
        label="Job title"
        placeholder="For example Sales Manager"
        autoComplete="off"
        error={errors.jobTitle?.message}
        {...form.register("jobTitle")}
      />
      <p className="text-sm text-muted-foreground">Printed beside their signature when they sign for the company.</p>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : "Save title"}
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
