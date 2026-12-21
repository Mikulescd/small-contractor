"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { deleteSalesTier, saveSalesTier, setTierRetired } from "@/app/(app)/settings/sales-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { SalesTier } from "@/lib/sales/queries";
import { formatRate, parseRate, rateInput, tierLabel } from "@/lib/sales/rates";
import { salesTierSchema, type SalesTierInput } from "@/lib/validation/sales";

/** `reps`: names of the people on each tier now, by tier id. */
export function SalesTiers({ tiers, reps }: { tiers: SalesTier[]; reps: Record<string, string[]> }) {
  const active = tiers.filter((t) => !t.retired);
  const retired = tiers.filter((t) => t.retired);
  const [adding, setAdding] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-3">
      {active.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tiers yet. Add one to start giving them to sales reps.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2" aria-label="Sales tiers">
          {active.map((t) => (
            <TierRow key={t.id} tier={t} reps={reps[t.id] ?? []} />
          ))}
        </ul>
      )}
      {adding ? (
        <div className="rounded-lg border p-4">
          <TierForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button type="button" size="touch" onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden />
          Add a tier
        </Button>
      )}
      {retired.length > 0 ? (
        <div className="grid gap-2">
          <h4 className="text-sm font-medium text-muted-foreground">Retired tiers</h4>
          <ul className="grid grid-cols-1 gap-2" aria-label="Retired tiers">
            {retired.map((t) => (
              <TierRow key={t.id} tier={t} reps={[]} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function TierRow({ tier, reps }: { tier: SalesTier; reps: string[] }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ error: string } | undefined>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
    });
  }

  function remove() {
    if (window.confirm(`Delete ${tierLabel(tier)}?`)) run(() => deleteSalesTier(tier.id));
  }

  if (editing) {
    return (
      <li className="rounded-lg border p-4">
        <TierForm tier={tier} reps={reps} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="grid grid-cols-1 gap-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">{tier.name}</p>
          {tier.retired ? null : (
            <p className="text-sm break-words text-muted-foreground">
              {reps.length ? reps.join(", ") : "No reps on this tier"}
            </p>
          )}
        </div>
        <span className="shrink-0 font-medium">{formatRate(tier.rateBp)}</span>
      </div>
      {tier.retired ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-label={`Bring back ${tier.name}`}
          disabled={pending}
          onClick={() => run(() => setTierRetired(tier.id, false))}
        >
          Bring back
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="touch"
            aria-label={`Edit ${tier.name}`}
            disabled={pending}
            onClick={() => {
              setError(null);
              setEditing(true);
            }}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="touch"
            aria-label={`${tier.used ? "Retire" : "Delete"} ${tier.name}`}
            disabled={pending}
            onClick={tier.used ? () => run(() => setTierRetired(tier.id, true)) : remove}
          >
            {tier.used ? "Retire" : "Delete"}
          </Button>
        </div>
      )}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}

function TierForm({ tier, reps = [], onDone }: { tier?: SalesTier; reps?: string[]; onDone: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SalesTierInput>({
    resolver: zodResolver(salesTierSchema),
    defaultValues: { name: tier?.name ?? "", rate: tier ? rateInput(tier.rateBp) : "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const rate = parseRate(values.rate);
    if (tier && reps.length > 0 && rate !== null && rate !== tier.rateBp) {
      const question = `Change ${tier.name} from ${formatRate(tier.rateBp)} to ${formatRate(rate)}?`;
      if (!window.confirm(`${question} This changes the rate for ${reps.join(", ")}.`)) return;
    }
    const result = await saveSalesTier(values, tier?.id);
    if (result?.error) setFormError(result.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={tier ? `Edit ${tier.name}` : "New tier"} className="grid gap-4">
      <FormField
        id="tierName"
        label="Tier name"
        autoComplete="off"
        placeholder="Tier 1"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <FormField
        id="tierRate"
        label="Commission rate (%)"
        inputMode="decimal"
        autoComplete="off"
        placeholder="10"
        error={errors.rate?.message}
        {...form.register("rate")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save tier"}
        </Button>
        <Button type="button" variant="outline" size="touch" disabled={isSubmitting} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
