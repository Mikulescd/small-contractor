"use client";

import { useState, useTransition } from "react";

import { acceptInvitation } from "@/app/invite/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";

export function AcceptInviteButton({ invitationId, companyName }: { invitationId: string; companyName: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function accept() {
    setError(null);
    startTransition(async () => {
      const result = await acceptInvitation(invitationId);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid gap-3">
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="button" size="touch" onClick={accept} disabled={pending}>
        {pending ? "Joining…" : `Join ${companyName}`}
      </Button>
    </div>
  );
}
