"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { assignCrew, unassignCrew } from "@/app/(app)/jobs/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type JobCrew = { id: string; name: string; retired: boolean; members: { id: string; name: string; isLeader: boolean }[] };

/** Crews on a job. Everyone on an assigned crew can see the job. */
export function CrewPanel({
  jobId,
  crews,
  assignedCrewIds,
  canEdit,
}: {
  jobId: string;
  crews: JobCrew[];
  assignedCrewIds: string[];
  canEdit: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const assigned = crews.filter((c) => assignedCrewIds.includes(c.id));
  const available = crews.filter((c) => !c.retired && !assignedCrewIds.includes(c.id));

  function run(action: () => Promise<{ error: string } | undefined>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
      else setSelected("");
    });
  }

  async function add(crewId: string) {
    const result = await assignCrew(jobId, crewId);
    if (!result || !("warnings" in result)) return result;
    if (!window.confirm(`${result.warnings.join("\n")}\n\nAdd the crew anyway?`)) return;
    const confirmed = await assignCrew(jobId, crewId, true);
    return confirmed && "error" in confirmed ? confirmed : undefined;
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {assigned.length === 0 ? (
        <p className="text-sm text-muted-foreground">No crew on this job yet.</p>
      ) : (
        <ul className="grid gap-2" aria-label="Crews on this job">
          {assigned.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl border p-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium break-words">
                  {c.name}
                  {c.retired ? <span className="font-normal text-muted-foreground"> (retired)</span> : null}
                </p>
                <p className="break-words text-muted-foreground">
                  {c.members.length === 0
                    ? "Nobody on this crew yet"
                    : c.members.map((m) => (m.isLeader ? `${m.name} (leader)` : m.name)).join(", ")}
                </p>
              </div>
              {canEdit ? (
                <button
                  type="button"
                  aria-label={`Take ${c.name} off this job`}
                  disabled={pending}
                  onClick={() => run(() => unassignCrew(jobId, c.id))}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"
                >
                  <XIcon className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit && available.length > 0 ? (
        <div className="flex gap-2">
          <select
            aria-label="Assign a crew"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base md:text-sm"
          >
            <option value="">Assign a crew…</option>
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="touch"
            disabled={!selected || pending}
            onClick={() => run(() => add(selected))}
          >
            Add crew
          </Button>
        </div>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
