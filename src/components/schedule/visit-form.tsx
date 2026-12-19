"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";

import { saveVisit } from "@/app/(app)/calendar/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { JobVisit } from "@/lib/schedule/queries";
import { visitSchema, type VisitInput } from "@/lib/validation/schedule";

export type CrewOption = { id: string; name: string; retired: boolean };

type Props = {
  jobId: string;
  crews: CrewOption[];
  visit?: JobVisit;
  defaults?: { startDate?: string; crewId?: string | null };
  onDone: () => void;
};

/** Adds a work visit, or edits the one passed in. Weekend and double-booking warnings can be saved anyway. */
export function VisitForm({ jobId, crews, visit, defaults, onDone }: Props) {
  const notesId = `visitNotes-${useId()}`;
  const [formError, setFormError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const form = useForm<VisitInput>({
    resolver: zodResolver(visitSchema),
    defaultValues: {
      startDate: visit?.startDate ?? defaults?.startDate ?? "",
      endDate: visit?.endDate ?? "",
      arrivalTime: visit?.arrivalTime ?? "",
      crewId: visit?.crewId ?? defaults?.crewId ?? "",
      notes: visit?.notes ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  // A retired crew can't take new work, but keeps the visits it has.
  const options = crews.filter((c) => !c.retired || c.id === visit?.crewId);

  async function save(values: VisitInput, confirmed: boolean) {
    setFormError(null);
    const result = await saveVisit(jobId, values, { visitId: visit?.id, confirmed });
    if (!result) return onDone();
    if ("warnings" in result) return setWarnings(result.warnings);
    setWarnings([]);
    setFormError(result.error);
  }

  return (
    <form
      onSubmit={form.handleSubmit((values) => save(values, false))}
      // Warnings are about what was entered, so any change needs a new check.
      onChange={() => setWarnings([])}
      noValidate
      aria-label={visit ? "Edit work dates" : "Add work dates"}
      className="grid grid-cols-1 gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="visitStart" label="Start date" type="date" error={errors.startDate?.message} {...form.register("startDate")} />
        <FormField
          id="visitEnd"
          label="Expected end (blank for one day)"
          type="date"
          error={errors.endDate?.message}
          {...form.register("endDate")}
        />
        <FormField
          id="visitArrival"
          label="Arrival time (optional)"
          type="time"
          error={errors.arrivalTime?.message}
          {...form.register("arrivalTime")}
        />
        <SelectField id="visitCrew" label="Crew" error={errors.crewId?.message} {...form.register("crewId")}>
          <option value="">No crew yet</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={notesId}>Notes for the crew (optional)</Label>
        <Textarea id={notesId} rows={2} className="px-3" {...form.register("notes")} />
        {errors.notes ? <p className="text-sm text-destructive">{errors.notes.message}</p> : null}
      </div>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      {warnings.length > 0 ? (
        <div role="alert" className="grid gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        {warnings.length > 0 ? (
          <Button
            key="anyway"
            type="button"
            size="touch"
            disabled={isSubmitting}
            className="flex-1"
            onClick={form.handleSubmit((values) => save(values, true))}
          >
            {isSubmitting ? "Saving…" : "Save anyway"}
          </Button>
        ) : (
          <Button key="save" type="submit" size="touch" disabled={isSubmitting} className="flex-1">
            {isSubmitting ? "Saving…" : "Save dates"}
          </Button>
        )}
        <Button type="button" variant="outline" size="touch" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
