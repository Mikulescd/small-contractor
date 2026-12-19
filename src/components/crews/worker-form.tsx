"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveCrewWorker } from "@/app/(app)/crews/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { CrewWorker } from "@/lib/crews/people";
import { crewWorkerSchema, type CrewWorkerInput } from "@/lib/validation/crew";

/** Adds someone who doesn't log in, or edits the one passed in. */
export function WorkerForm({ worker, onDone }: { worker?: CrewWorker; onDone?: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CrewWorkerInput>({
    resolver: zodResolver(crewWorkerSchema),
    defaultValues: { name: worker?.name ?? "", phone: worker?.phone ?? "", email: worker?.email ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveCrewWorker(values, worker?.id);
    if (result?.field) return form.setError(result.field, { message: result.error }, { shouldFocus: true });
    if (result) return setFormError(result.error);
    if (!worker) form.reset();
    onDone?.();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3" aria-label={worker ? `Edit ${worker.name}` : "Add a person"}>
      <FormField id="workerName" label="Name" autoComplete="off" error={errors.name?.message} {...form.register("name")} />
      <FormField
        id="workerPhone"
        label="Mobile phone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        error={errors.phone?.message}
        {...form.register("phone")}
      />
      <FormField
        id="workerEmail"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="off"
        error={errors.email?.message}
        {...form.register("email")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : worker ? "Save" : "Add person"}
        </Button>
        {worker ? (
          <Button type="button" variant="outline" size="touch" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
