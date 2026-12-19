"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveInspections } from "@/app/(app)/calendar/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import type { JobSchedule } from "@/lib/schedule/queries";
import { inspectionSchema, type InspectionInput } from "@/lib/validation/schedule";

type Props = {
  jobId: string;
  inspection: JobSchedule["inspection"];
  members: { userId: string; name: string }[];
  salesRep: string | null;
  onDone: () => void;
};

/** The customer's own check and the final inspection. Clearing a date removes it. */
export function InspectionForm({ jobId, inspection, members, salesRep, onDone }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<InspectionInput>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      customerDate: inspection.customerDate ?? "",
      finalDate: inspection.finalDate ?? "",
      finalTime: inspection.finalTime ?? "",
      inspectorUserId: inspection.inspectorUserId ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveInspections(jobId, values);
    if (result) setFormError(result.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Inspection dates" className="grid grid-cols-1 gap-4">
      <FormField
        id="customerInspection"
        label="Customer self-inspection (optional)"
        type="date"
        error={errors.customerDate?.message}
        {...form.register("customerDate")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="finalInspection"
          label="Final inspection date"
          type="date"
          error={errors.finalDate?.message}
          {...form.register("finalDate")}
        />
        <FormField
          id="finalInspectionTime"
          label="Final inspection time"
          type="time"
          error={errors.finalTime?.message}
          {...form.register("finalTime")}
        />
      </div>
      <SelectField id="inspector" label="Who does it with the customer" {...form.register("inspectorUserId")}>
        <option value="">{salesRep ? `Sales rep (${salesRep})` : "Sales rep (none set yet)"}</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.name}
          </option>
        ))}
      </SelectField>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : "Save inspections"}
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
