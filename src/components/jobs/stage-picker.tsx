"use client";

import { useState, useTransition } from "react";

import { moveJobStage } from "@/app/(app)/jobs/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Stage = { id: string; name: string; system_key: string | null };

/** Big tap targets for moving a job between stages. Lost asks for a reason (staff only). */
export function StagePicker({
  jobId,
  stages,
  currentStageId,
  canMarkLost,
}: {
  jobId: string;
  stages: Stage[];
  currentStageId: string;
  canMarkLost: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [askingLost, setAskingLost] = useState(false);
  const [reason, setReason] = useState("");
  const lostStage = stages.find((s) => s.system_key === "lost");
  const choices = stages.filter((s) => s.system_key !== "lost" || canMarkLost);

  function move(stageId: string, lostReason = "") {
    setError(null);
    startTransition(async () => {
      const result = await moveJobStage(jobId, stageId, lostReason);
      if (result?.error) setError(result.error);
      else {
        setAskingLost(false);
        setReason("");
      }
    });
  }

  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Stage" className="flex flex-wrap gap-2">
        {choices.map((s) => {
          const current = s.id === currentStageId;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={current}
              disabled={pending}
              onClick={() => (s.id === lostStage?.id ? setAskingLost(true) : !current && move(s.id))}
              className={cn(
                "h-11 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-60",
                current ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
              )}
            >
              {s.name}
            </button>
          );
        })}
      </div>
      {askingLost && lostStage ? (
        <form
          className="grid gap-3 rounded-xl border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            move(lostStage.id, reason);
          }}
        >
          <FormField
            id="lost-reason"
            label="Why was this job lost?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Went with another roofer"
            autoFocus
          />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="ghost" size="touch" onClick={() => setAskingLost(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" size="touch" disabled={pending || !reason.trim()}>
              Mark lost
            </Button>
          </div>
        </form>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
