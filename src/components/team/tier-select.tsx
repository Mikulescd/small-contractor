"use client";

import { useState, useTransition } from "react";

import { assignRepTier } from "@/app/(app)/agreements/actions";
import { setInviteTier } from "@/app/(app)/settings/sales-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import type { SalesTier } from "@/lib/sales/queries";
import { tierLabel } from "@/lib/sales/rates";

type Props = {
  /** Who it's for, as shown in the question before a change. */
  name: string;
  /** Tiers that aren't retired. */
  tiers: SalesTier[];
  /** The tier in force (or picked on the invite). */
  tierId: string | null;
  target: { userId: string } | { invitationId: string };
  /** Today for the company, the default effective date. */
  today?: string;
  /** The agreement's name, for messages. */
  agreementName?: string;
};

/**
 * A sales rep's tier, or the one an invited rep starts on. Invites save right away. For a rep, when
 * the company uses agreements, a change sends an agreement instead (after asking for its effective
 * date), and the tier changes once both have signed.
 */
export function TierSelect({ name, tiers, tierId, target, today, agreementName = "agreement" }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [effectiveDate, setEffectiveDate] = useState(today ?? "");

  function assign(userId: string, next: string, date: string | null) {
    startTransition(async () => {
      const result = await assignRepTier(userId, next, date);
      if ("error" in result) setError(result.error);
      else if ("needsDate" in result) setAsking(next);
      else {
        setAsking(null);
        if (result.outcome === "sent") {
          setNotice(`${agreementName} sent to ${name}. Their tier changes once they and an owner have signed.`);
        } else if (result.outcome === "cancelled") {
          setNotice(`The open ${agreementName} for another tier was cancelled.`);
        }
      }
    });
  }

  function change(next: string) {
    setError(null);
    setNotice(null);
    setAsking(null);
    if ("invitationId" in target) {
      const invitationId = target.invitationId;
      startTransition(async () => {
        const result = await setInviteTier(invitationId, next || null);
        if (result?.error) setError(result.error);
      });
      return;
    }
    if (!next) return;
    const from = tiers.find((t) => t.id === tierId);
    const to = tiers.find((t) => t.id === next);
    if (from && to && from.id !== to.id && !window.confirm(`Move ${name} from ${tierLabel(from)} to ${tierLabel(to)}?`)) return;
    assign(target.userId, next, null);
  }

  if (tiers.length === 0) {
    return <p className="text-sm text-muted-foreground">Add sales tiers in Settings to choose this rep&apos;s rate.</p>;
  }
  const invite = "invitationId" in target;
  const askingTier = tiers.find((t) => t.id === asking);
  return (
    <div className="grid gap-2">
      <SelectField
        id="salesTier"
        label="Sales tier"
        aria-label={`Sales tier for ${name}`}
        value={asking ?? tierId ?? ""}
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
      {askingTier && !invite ? (
        <div className="grid gap-3 rounded-lg border p-3">
          <p className="text-sm">
            {name} gets an {agreementName} to sign for {tierLabel(askingTier)}.
          </p>
          <FormField
            id="agreementEffectiveDate"
            label="Effective date"
            type="date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="touch"
              disabled={pending || !effectiveDate}
              onClick={() => assign(target.userId, askingTier.id, effectiveDate)}
            >
              {pending ? "Sending…" : "Send agreement"}
            </Button>
            <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
