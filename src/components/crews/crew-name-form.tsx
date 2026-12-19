"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { createCrew, renameCrew } from "@/app/(app)/crews/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { crewNameSchema, type CrewNameInput } from "@/lib/validation/crew";

/** Adds a crew, or renames the one passed in. */
export function CrewNameForm({ crew, onDone }: { crew?: { id: string; name: string }; onDone?: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CrewNameInput>({
    resolver: zodResolver(crewNameSchema),
    defaultValues: { name: crew?.name ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = crew ? await renameCrew(crew.id, values) : await createCrew(values);
    if (result?.error) return setFormError(result.error);
    if (!crew) form.reset();
    onDone?.();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3">
      <FormField
        id="crewName"
        label={crew ? "New crew name" : "Crew name"}
        autoComplete="off"
        error={errors.name?.message}
        {...form.register("name")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : crew ? "Save name" : "Add crew"}
        </Button>
        {crew ? (
          <Button type="button" variant="outline" size="touch" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
