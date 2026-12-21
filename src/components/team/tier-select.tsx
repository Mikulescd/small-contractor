"use client";

import { useState, useTransition } from "react";

import { setInviteTier, setRepTier } from "@/app/(app)/settings/sales-actions";
import { FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import type { SalesTier } from "@/lib/sales/queries";
import { tierLabel } from "@/lib/sales/rates";

type Props = {
  /** Who it's for, as shown in the question before a change. */
  name: string;
  /** Tiers that aren't retired. */
  tiers: SalesTier[];
  tierId: string | null;
  target: { userId: string } | { invitationId: string };
};

/** A sales rep's tier, or the one an invited rep starts on. Saves right away. Owners only. */
export function TierSelect({ name, tiers, tierId, target }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const invite = "invitationId" in target;

  function change(next: string) {
    const from = tiers.find((t) => t.id === tierId);
    const to = tiers.find((t) => t.id === next);
    if (!invite && from && to && !window.confirm(`Move ${name} from ${tierLabel(from)} to ${tierLabel(to)}?`)) return;
    setError(null);
    startTransition(async () => {
      const result =
        "invitationId" in target
          ? await setInviteTier(target.invitationId, next || null)
          : await setRepTier(target.userId, next);
      if (result?.error) setError(result.error);
    });
  }

  if (tiers.length === 0) {
    return <p className="text-sm text-muted-foreground">Add sales tiers in Settings to choose this rep&apos;s rate.</p>;
  }
  return (
    <div className="grid gap-2">
      <SelectField
        id="salesTier"
        label="Sales tier"
        aria-label={`Sales tier for ${name}`}
        value={tierId ?? ""}
        disabled={pending}
        onChange={(e) => change(e.target.value)}
      >
        {invite || !tierId ? <option value="">{invite ? "Choose later" : "Choose a tier…"}</option> : null}
        {tiers.map((t) => (
          <option key={t.id} value={t.id}>
            {tierLabel(t)}
          </option>
        ))}
      </SelectField>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
