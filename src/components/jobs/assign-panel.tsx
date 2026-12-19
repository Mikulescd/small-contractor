"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { assignUser, unassignUser } from "@/app/(app)/jobs/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type Member = { userId: string; name: string; role: string };

const ROLE = { owner: "Owner", admin: "Admin", sales: "Sales", office: "Office", crew: "Crew" } as Record<string, string>;

export function AssignPanel({
  jobId,
  members,
  assignedUserIds,
  canEdit,
}: {
  jobId: string;
  members: Member[];
  assignedUserIds: string[];
  canEdit: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const assigned = members.filter((m) => assignedUserIds.includes(m.userId));
  const available = members.filter((m) => !assignedUserIds.includes(m.userId));

  function run(action: () => Promise<{ error: string } | undefined>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
      else setSelected("");
    });
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {assigned.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody assigned yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label="Assigned">
          {assigned.map((m) => (
            <li key={m.userId} className="flex h-11 items-center gap-1 rounded-full border pr-1 pl-4 text-sm">
              <span className="font-medium">{m.name}</span>
              <span className="text-muted-foreground">· {ROLE[m.role] ?? m.role}</span>
              {canEdit ? (
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  disabled={pending}
                  onClick={() => run(() => unassignUser(jobId, m.userId))}
                  className="ml-1 inline-flex size-9 items-center justify-center rounded-full hover:bg-muted"
                >
                  <XIcon className="size-4" aria-hidden />
                </button>
              ) : (
                <span className="w-3" />
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && available.length > 0 ? (
        <div className="flex gap-2">
          <select
            aria-label="Assign someone"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base md:text-sm"
          >
            <option value="">Assign someone…</option>
            {available.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} ({ROLE[m.role] ?? m.role})
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="touch"
            disabled={!selected || pending}
            onClick={() => run(() => assignUser(jobId, selected))}
          >
            Assign
          </Button>
        </div>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
