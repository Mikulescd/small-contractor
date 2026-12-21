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

type ListProps = {
  tiers: SalesTier[];
  /** Names of the people on each tier now, by tier id. */
  reps: Record<string, string[]>;
  /** A ready agreement template: changing a rate sends new agreements. */
  agreementsOn: boolean;
  /** Today for the company, the default effective date. */
  today: string;
};

export function SalesTiers({ tiers, reps, agreementsOn, today }: ListProps) {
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
            <TierRow key={t.id} tier={t} reps={reps[t.id] ?? []} agreementsOn={agreementsOn} today={today} />
          ))}
        </ul>
      )}
      {adding ? (
        <div className="rounded-lg border p-4">
          <TierForm agreementsOn={agreementsOn} today={today} onDone={() => setAdding(false)} />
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
              <TierRow key={t.id} tier={t} reps={[]} agreementsOn={agreementsOn} today={today} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

type RowProps = { tier: SalesTier; reps: string[]; agreementsOn: boolean; today: string };

function TierRow({ tier, reps, agreementsOn, today }: RowProps) {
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
        <TierForm tier={tier} reps={reps} agreementsOn={agreementsOn} today={today} onDone={() => setEditing(false)} />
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

type FormProps = { tier?: SalesTier; reps?: string[]; agreementsOn: boolean; today: string; onDone: () => void };

function TierForm({ tier, reps = [], agreementsOn, today, onDone }: FormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [effectiveDate, setEffectiveDate] = useState(today);
  const [sent, setSent] = useState<number | null>(null);
  const asksDate = Boolean(tier) && agreementsOn && reps.length > 0;
  const form = useForm<SalesTierInput>({
    resolver: zodResolver(salesTierSchema),
    defaultValues: { name: tier?.name ?? "", rate: tier ? rateInput(tier.rateBp) : "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const rate = parseRate(values.rate);
    const rateChanged = Boolean(tier) && rate !== null && rate !== tier?.rateBp;
    if (tier && reps.length > 0 && rate !== null && rateChanged) {
      const question = `Change ${tier.name} from ${formatRate(tier.rateBp)} to ${formatRate(rate)}?`;
      const effect = agreementsOn
        ? `${reps.join(", ")} will each get a new agreement to sign at the new rate. Their current agreement stays until they and an owner sign.`
        : `This changes the rate for ${reps.join(", ")}.`;
      if (!window.confirm(`${question} ${effect}`)) return;
    }
    const result = await saveSalesTier(values, tier?.id, asksDate && rateChanged ? effectiveDate : undefined);
    if (result && "error" in result) setFormError(result.error);
    else if (result && "sent" in result && result.sent > 0) setSent(result.sent);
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
      {asksDate ? (
        <FormField
          id="tierEffectiveDate"
          label="Effective date of new agreements (if the rate changes)"
          type="date"
          value={effectiveDate}
          onChange={(e) => setEffectiveDate(e.target.value)}
        />
      ) : null}
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      {sent !== null ? (
        <FormMessage tone="success">
          Saved. {sent === 1 ? "1 new agreement was" : `${sent} new agreements were`} sent to sign.
        </FormMessage>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting || sent !== null}>
          {isSubmitting ? "Saving…" : "Save tier"}
        </Button>
        <Button type="button" variant="outline" size="touch" disabled={isSubmitting} onClick={onDone}>
          {sent !== null ? "Done" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}
