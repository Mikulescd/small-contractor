"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";

import { addNote } from "@/app/(app)/jobs/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { noteSchema, type NoteInput } from "@/lib/validation/job";

export function NoteForm({ jobId }: { jobId: string }) {
  const id = `note-${useId()}`;
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NoteInput>({ resolver: zodResolver(noteSchema), defaultValues: { body: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await addNote(jobId, values);
    if (result?.error) setFormError(result.error);
    else form.reset();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-2">
      <Label htmlFor={id} className="sr-only">
        Add a note
      </Label>
      <Textarea
        id={id}
        rows={2}
        placeholder="Add a note…"
        className="min-h-20 px-3"
        aria-invalid={errors.body ? true : undefined}
        {...form.register("body")}
      />
      {errors.body ? <p className="text-sm text-destructive">{errors.body.message}</p> : null}
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting} className="justify-self-end">
        {isSubmitting ? "Adding…" : "Add note"}
      </Button>
    </form>
  );
}
