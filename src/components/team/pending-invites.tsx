"use client";

import { useState, useTransition } from "react";

import { cancelInvite, newInviteLink } from "@/app/(app)/team/actions";
import { FormMessage } from "@/components/form-field";
import { LocalTime } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import type { SalesTier } from "@/lib/sales/queries";
import type { PendingInvite } from "@/lib/team/queries";

import { InviteLinkBox } from "./invite-link-box";
import { TierSelect } from "./tier-select";

type Props = {
  invites: PendingInvite[];
  /** Sales tiers to choose from; null for anyone who can't manage them. */
  tiers: SalesTier[] | null;
  tierByInvite: Record<string, string>;
};

export function PendingInvites({ invites, tiers, tierByInvite }: Props) {
  if (invites.length === 0) return <p className="text-sm text-muted-foreground">No open invites.</p>;
  return (
    <ul className="grid gap-3" aria-label="Open invites">
      {invites.map((invite) => (
        <InviteRow key={invite.id} invite={invite} tiers={tiers} tierId={tierByInvite[invite.id] ?? null} />
      ))}
    </ul>
  );
}

type RowProps = { invite: PendingInvite; tiers: SalesTier[] | null; tierId: string | null };

function InviteRow({ invite, tiers, tierId }: RowProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  function renew() {
    setError(null);
    startTransition(async () => {
      const result = await newInviteLink(invite.id);
      if ("error" in result) setError(result.error);
      else setLink(result.link);
    });
  }

  function cancel() {
    if (!window.confirm(`Cancel the invite for ${invite.email}? Their link will stop working.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelInvite(invite.id);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="min-w-0">
        <p className="font-medium break-all">{invite.email}</p>
        <p className="text-sm text-muted-foreground">
          {ROLE_LABELS[invite.role]} ·{" "}
          {invite.expired ? (
            <span className="text-destructive">Expired</span>
          ) : (
            <>
              Expires <LocalTime iso={invite.expiresAt} format="date" />
            </>
          )}
        </p>
        {invite.replaces ? (
          <p className="mt-1 text-sm break-words">
            {invite.replaces.matches === 1
              ? `When they join, their login replaces ${invite.replaces.name} (no login) on your crews.`
              : "More than one person without a login has this email or phone, so nobody will be swapped. Use “Invite to log in” on the right person under Crews."}
          </p>
        ) : null}
      </div>
      {tiers && invite.role === "sales" ? (
        <TierSelect name={invite.email} tiers={tiers} tierId={tierId} target={{ invitationId: invite.id }} />
      ) : null}
      {link ? <InviteLinkBox link={link} email={invite.email} /> : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="touch" onClick={renew} disabled={pending}>
          New link
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={cancel} disabled={pending}>
          Cancel invite
        </Button>
      </div>
    </li>
  );
}
