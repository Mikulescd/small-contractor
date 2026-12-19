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
import { ROLE_LABELS } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import type { Crew } from "@/lib/crews/queries";

import { CrewNameForm } from "./crew-name-form";

type Member = { userId: string; name: string; role: UserRole };
type Props = { crew: Crew; members: Member[]; myUserId: string; canManage: boolean };

export function CrewCard({ crew, members, myUserId, canManage }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const onCrew = members.filter((m) => crew.memberIds.includes(m.userId));
  const available = members.filter((m) => !crew.memberIds.includes(m.userId));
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
          {crew.memberIds.includes(myUserId) ? <p className="text-sm text-muted-foreground">You&apos;re on this crew</p> : null}
        </div>
      )}

      {onCrew.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody on this crew yet.</p>
      ) : (
        <ul className="grid gap-1" aria-label={`${crew.name} members`}>
          {onCrew.map((m) => (
            <li key={m.userId} className="flex min-h-11 items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">
                <span className="font-medium">{m.name}</span>
                {m.userId === crew.leaderUserId ? <span className="text-muted-foreground"> · Leader</span> : null}
              </span>
              {editable ? (
                <button
                  type="button"
                  aria-label={`Take ${m.name} off ${crew.name}`}
                  disabled={pending}
                  onClick={() => run(() => removeCrewMember(crew.id, m.userId))}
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
                const userId = e.target.value;
                if (userId) run(() => addCrewMember(crew.id, userId));
              }}
            >
              <option value="">Choose a person…</option>
              {available.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name} ({ROLE_LABELS[m.role]})
                </option>
              ))}
            </SelectField>
          ) : null}
          {onCrew.length > 0 ? (
            <SelectField
              id="crewLeader"
              label="Leader"
              value={crew.leaderUserId ?? ""}
              disabled={pending}
              onChange={(e) => {
                const userId = e.target.value || null;
                run(() => setCrewLeader(crew.id, userId));
              }}
            >
              <option value="">No leader</option>
              {onCrew.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </SelectField>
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
