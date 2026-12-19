"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";

import {
  addCrewMember,
  removeCrewMember,
  setCrewLeader,
  setCrewRetired,
  type CrewActionResult,
} from "@/app/(app)/crews/actions";
import { FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { formatPhone, telHref } from "@/lib/contacts/format";
import type { Crew, CrewPerson } from "@/lib/crews/people";

import { CrewNameForm } from "./crew-name-form";

type Props = { crew: Crew; people: CrewPerson[]; myUserId: string; canManage: boolean; workerLeadersAllowed: boolean };

export function CrewCard({ crew, people, myUserId, canManage, workerLeadersAllowed }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const onCrew = people.filter((p) => crew.memberKeys.includes(p.key));
  const available = people.filter((p) => !crew.memberKeys.includes(p.key));
  const canLead = onCrew.filter((p) => workerLeadersAllowed || p.key.startsWith("user:"));
  const editable = canManage && !crew.retired;

  function run(action: () => Promise<CrewActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
    });
  }

  function retire() {
    if (window.confirm(`Retire ${crew.name}? It stays on the jobs it has but can't be put on new ones.`)) {
      run(() => setCrewRetired(crew.id, true));
    }
  }

  return (
    <li className="grid gap-4 rounded-xl border p-4" aria-label={crew.name}>
      {renaming ? (
        <CrewNameForm crew={crew} onDone={() => setRenaming(false)} />
      ) : (
        <div className="min-w-0">
          <h3 className="font-medium break-words">{crew.name}</h3>
          {crew.memberKeys.includes(`user:${myUserId}`) ? <p className="text-sm text-muted-foreground">You&apos;re on this crew</p> : null}
        </div>
      )}

      {onCrew.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody on this crew yet.</p>
      ) : (
        <ul className="grid gap-1" aria-label={`${crew.name} members`}>
          {onCrew.map((m) => (
            <li key={m.key} className="flex min-h-11 items-center justify-between gap-2 text-sm">
              <div className="min-w-0 break-words">
                <p>
                  <span className="font-medium">{m.name}</span>
                  {m.key === crew.leaderKey ? <span className="text-muted-foreground"> · Leader</span> : null}
                </p>
                {telHref(m.phone) ? (
                  <a
                    href={telHref(m.phone)!}
                    className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4"
                  >
                    {formatPhone(m.phone)}
                  </a>
                ) : m.email ? (
                  <p className="text-muted-foreground">{m.email}</p>
                ) : null}
              </div>
              {editable ? (
                <button
                  type="button"
                  aria-label={`Take ${m.name} off ${crew.name}`}
                  disabled={pending}
                  onClick={() => run(() => removeCrewMember(crew.id, m.key))}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"
                >
                  <XIcon className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {editable ? (
        <>
          {available.length > 0 ? (
            <SelectField
              id="crewMember"
              label="Add someone"
              value=""
              disabled={pending}
              onChange={(e) => {
                const key = e.target.value;
                if (key) run(() => addCrewMember(crew.id, key));
              }}
            >
              <option value="">Choose a person…</option>
              {available.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.name} ({m.detail})
                </option>
              ))}
            </SelectField>
          ) : null}
          {canLead.length > 0 ? (
            <SelectField
              id="crewLeader"
              label="Leader"
              value={crew.leaderKey ?? ""}
              disabled={pending}
              onChange={(e) => {
                const key = e.target.value || null;
                run(() => setCrewLeader(crew.id, key));
              }}
            >
              <option value="">No leader</option>
              {canLead.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.name}
                </option>
              ))}
            </SelectField>
          ) : null}
          {canLead.length < onCrew.length ? (
            <p className="text-sm text-muted-foreground">
              People without a login can&apos;t be the leader. An owner or admin can change this in Crew settings.
            </p>
          ) : null}
          {renaming ? null : (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setRenaming(true)}>
                Rename
              </Button>
              <Button type="button" variant="outline" size="touch" disabled={pending} onClick={retire}>
                Retire
              </Button>
            </div>
          )}
        </>
      ) : null}
      {canManage && crew.retired ? (
        <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => run(() => setCrewRetired(crew.id, false))}>
          Bring back
        </Button>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}
