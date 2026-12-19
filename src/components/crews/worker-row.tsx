"use client";

import { useState, useTransition } from "react";

import { deleteCrewWorker } from "@/app/(app)/crews/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/contacts/format";
import type { CrewWorker } from "@/lib/crews/people";

import { WorkerForm } from "./worker-form";

export function WorkerRow({ worker }: { worker: CrewWorker }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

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
        </>
      )}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}
