"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";

import { saveContractDetails } from "@/app/(app)/jobs/contract-actions";
import { ButtonLink } from "@/components/button-link";
import { FormField, FormMessage } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DEDUCTIBLE_TIMING_LABELS, DEDUCTIBLE_TIMINGS } from "@/lib/contracts/ready";
import { SCOPE_SECTION_LABELS, SCOPE_SECTIONS, type ScopeItem } from "@/lib/scope/items";
import { contractDetailsSchema, type ContractDetailsInput } from "@/lib/validation/contract";

type Props = {
  jobId: string;
  isInsurance: boolean;
  /** Items in the form's scope rows, same order as defaultValues.scope. */
  items: ScopeItem[];
  defaultValues: ContractDetailsInput;
};

export function ContractForm({ jobId, isInsurance, items, defaultValues }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ContractDetailsInput>({ resolver: zodResolver(contractDetailsSchema), defaultValues });
  const { errors, isSubmitting } = form.formState;
  const notesId = useId();
  const exclusionsId = useId();

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveContractDetails(jobId, values);
    if (result?.error) setFormError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Contract details" className="grid gap-8">
      <FormSection title="Second owner (optional)">
        <p className="text-sm text-muted-foreground">The first owner is the job&apos;s customer. Add a second owner who also signs.</p>
        <FormField id="owner2Name" label="Name" autoComplete="off" error={errors.owner2Name?.message} {...form.register("owner2Name")} />
        <FormField
          id="owner2Phone"
          label="Phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          error={errors.owner2Phone?.message}
          {...form.register("owner2Phone")}
        />
        <FormField
          id="owner2Email"
          label="Email"
          type="email"
          autoComplete="off"
          error={errors.owner2Email?.message}
          {...form.register("owner2Email")}
        />
      </FormSection>

      {SCOPE_SECTIONS.map((section) => {
        const rows = items.map((item, index) => ({ item, index })).filter((r) => r.item.section === section);
        if (!rows.length) return null;
        return (
          <FormSection key={section} title={`Scope: ${SCOPE_SECTION_LABELS[section]}`}>
            <ul className="grid grid-cols-1 gap-2" aria-label={`Scope: ${SCOPE_SECTION_LABELS[section]}`}>
              {rows.map(({ item, index }) => (
                <ScopeRow key={item.id} item={item} index={index} control={form.control} register={form.register} error={errors.scope?.[index]} />
              ))}
            </ul>
          </FormSection>
        );
      })}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No scope list yet. Owners, and anyone allowed to manage sales settings, add it in Settings → Sales settings.
        </p>
      ) : null}

      <FormSection title="Notes and exclusions">
        <div className="grid gap-2">
          <Label htmlFor={notesId}>Notes and upgrades</Label>
          <Textarea id={notesId} rows={3} className="min-h-24 px-3" aria-invalid={errors.notes ? true : undefined} {...form.register("notes")} />
          {errors.notes ? <p className="text-sm text-destructive">{errors.notes.message}</p> : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={exclusionsId}>Exclusions</Label>
          <Textarea
            id={exclusionsId}
            rows={3}
            className="min-h-24 px-3"
            aria-invalid={errors.exclusions ? true : undefined}
            {...form.register("exclusions")}
          />
          {errors.exclusions ? <p className="text-sm text-destructive">{errors.exclusions.message}</p> : null}
        </div>
      </FormSection>

      <FormSection title="Payments">
        {isInsurance ? (
          <SelectField id="deductibleTiming" label="Deductible is paid" error={errors.deductibleTiming?.message} {...form.register("deductibleTiming")}>
            <option value="">Choose when</option>
            {DEDUCTIBLE_TIMINGS.map((t) => (
              <option key={t} value={t}>
                {DEDUCTIBLE_TIMING_LABELS[t]}
              </option>
            ))}
          </SelectField>
        ) : null}
        <FormField
          id="upgrades"
          label="Upgrades ($)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          error={errors.upgrades?.message}
          {...form.register("upgrades")}
        />
        {isInsurance ? (
          <p className="text-sm text-muted-foreground">Total out of pocket is the deductible plus upgrades, worked out for you.</p>
        ) : null}
      </FormSection>

      <FormSection title="Estimated dates">
        <FormField id="estimatedStart" label="Estimated start" type="date" error={errors.estimatedStart?.message} {...form.register("estimatedStart")} />
        <FormField
          id="estimatedCompletion"
          label="Estimated completion"
          type="date"
          error={errors.estimatedCompletion?.message}
          {...form.register("estimatedCompletion")}
        />
      </FormSection>

      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save contract details"}
        </Button>
        <ButtonLink variant="outline" size="touch" href={`/jobs/${jobId}#contract-details`}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

type RowProps = {
  item: ScopeItem;
  index: number;
  control: Control<ContractDetailsInput>;
  register: UseFormRegister<ContractDetailsInput>;
  error?: { amount?: { message?: string }; detail?: { message?: string } };
};

function ScopeRow({ item, index, control, register, error }: RowProps) {
  const picked = useWatch({ control, name: `scope.${index}.picked` });
  const checkId = useId();
  return (
    <li className="grid grid-cols-1 gap-3 rounded-lg border p-3">
      <label htmlFor={checkId} className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <input id={checkId} type="checkbox" className="size-6 shrink-0 accent-primary" {...register(`scope.${index}.picked`)} />
        <span className="break-words">
          {item.name}
          {item.retired ? <span className="font-normal text-muted-foreground"> (retired)</span> : null}
        </span>
      </label>
      {picked ? (
        <div className="grid grid-cols-1 gap-3 pl-9">
          {item.choices.length ? (
            <fieldset className="grid gap-2">
              <legend className="sr-only">{item.name}: choose one</legend>
              <div className="flex flex-wrap gap-2">
                {item.choices.map((c) => (
                  <label
                    key={c}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 has-checked:border-primary has-checked:bg-primary/10"
                  >
                    <input type="radio" value={c} className="size-5 accent-primary" {...register(`scope.${index}.choice`)} />
                    {c}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {item.numberLabel ? (
            <FormField
              id={`scopeAmount${index}`}
              label={`${item.name}: ${item.numberLabel}`}
              inputMode="decimal"
              autoComplete="off"
              error={error?.amount?.message}
              {...register(`scope.${index}.amount`)}
            />
          ) : null}
          {item.textLabel ? (
            <FormField
              id={`scopeDetail${index}`}
              label={`${item.name}: ${item.textLabel}`}
              autoComplete="off"
              error={error?.detail?.message}
              {...register(`scope.${index}.detail`)}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
