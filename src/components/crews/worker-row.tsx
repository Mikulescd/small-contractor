"use client";

import { useState, useTransition } from "react";

import { deleteCrewWorker } from "@/app/(app)/crews/actions";
import { inviteCrewWorker } from "@/app/(app)/team/actions";
import { FormMessage } from "@/components/form-field";
import { InviteLinkBox } from "@/components/team/invite-link-box";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/contacts/format";
import type { CrewWorker } from "@/lib/crews/people";

import { WorkerForm } from "./worker-form";

type Props = {
  worker: CrewWorker;
  /** Owners and admins. */
  canInvite: boolean;
  /** They already have an open invite. */
  invited: boolean;
};

export function WorkerRow({ worker, canInvite, invited }: Props) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [invite, setInvite] = useState<{ link: string; email: string } | null>(null);

  function sendInvite() {
    setError(null);
    startTransition(async () => {
      const result = await inviteCrewWorker(worker.id);
      if ("error" in result) setError(result.error);
      else setInvite(result);
    });
  }

  function remove() {
    if (!window.confirm(`Delete ${worker.name}? Their details are deleted and they come off every crew.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteCrewWorker(worker.id);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <li className="grid gap-3 rounded-xl border p-4" aria-label={worker.name}>
      {editing ? (
        <WorkerForm worker={worker} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="min-w-0 text-sm">
            <p className="text-base font-medium break-words">{worker.name}</p>
            {worker.phone ? <p className="text-muted-foreground">{formatPhone(worker.phone)}</p> : null}
            {worker.email ? <p className="break-all text-muted-foreground">{worker.email}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button type="button" variant="outline" size="touch" disabled={pending} onClick={remove}>
              Delete
            </Button>
          </div>
          {canInvite && worker.email ? (
            <div className="grid gap-2">
              {invited ? (
                <p className="text-sm text-muted-foreground">
                  Invited. When they join, their login takes this entry&apos;s place on their crews.
                </p>
              ) : null}
              <Button type="button" variant="outline" size="touch" disabled={pending} onClick={sendInvite}>
                {invited ? "New invite link" : "Invite to log in"}
              </Button>
            </div>
          ) : null}
          {canInvite && !worker.email ? (
            <p className="text-sm text-muted-foreground">To invite them to log in, add their email first.</p>
          ) : null}
          {invite ? <InviteLinkBox link={invite.link} email={invite.email} /> : null}
        </>
      )}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}
