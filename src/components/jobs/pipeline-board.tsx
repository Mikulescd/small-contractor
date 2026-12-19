"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";

import { moveJobStage } from "@/app/(app)/jobs/actions";
import { FormMessage } from "@/components/form-field";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

import { JobCardContent } from "./job-card";

type Stage = { id: string; name: string; system_key: string | null };
type Job = {
  id: string;
  title: string;
  stage_id: string;
  is_insurance: boolean;
  estimated_value_cents: number | null;
  owner_user_id: string | null;
  contacts: { display_name: string | null } | null;
  properties: { street: string; city: string | null } | null;
  job_crews: { crews: { name: string } | null }[];
};

const DRAG_TYPE = "application/x-roofcrm-job";

/**
 * Kanban board. Desktop: drag cards between columns. Phones: swipe between full-width
 * columns and tap a job to change its stage there (touch drag-and-drop is unreliable).
 */
export function PipelineBoard({
  stages,
  jobs,
  ownerNames,
  canMarkLost,
}: {
  stages: Stage[];
  jobs: Job[];
  ownerNames: Record<string, string>;
  canMarkLost: boolean;
}) {
  const [optimisticJobs, applyMove] = useOptimistic(jobs, (state, move: { jobId: string; stageId: string }) =>
    state.map((j) => (j.id === move.jobId ? { ...j, stage_id: move.stageId } : j)),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  function drop(stage: Stage, jobId: string) {
    setDragOver(null);
    const job = optimisticJobs.find((j) => j.id === jobId);
    if (!job || job.stage_id === stage.id) return;
    let reason = "";
    if (stage.system_key === "lost") {
      if (!canMarkLost) {
        setError("Only office staff can mark a job lost.");
        return;
      }
      reason = window.prompt(`Why was "${job.title}" lost?`)?.trim() ?? "";
      if (!reason) return;
    }
    setError(null);
    startTransition(async () => {
      applyMove({ jobId, stageId: stage.id });
      const result = await moveJobStage(jobId, stage.id, reason);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid gap-3">
      {error ? (
        <div className="px-4 md:px-8">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      ) : null}
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:snap-none md:px-8">
        {stages.map((stage) => {
          const stageJobs = optimisticJobs.filter((j) => j.stage_id === stage.id);
          const total = stageJobs.reduce((sum, j) => sum + (j.estimated_value_cents ?? 0), 0);
          return (
            <section
              key={stage.id}
              aria-label={`${stage.name} column`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                setDragOver(stage.id);
              }}
              onDragLeave={() => setDragOver((s) => (s === stage.id ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                drop(stage, e.dataTransfer.getData(DRAG_TYPE));
              }}
              className={cn(
                "flex w-[85%] shrink-0 snap-start flex-col rounded-xl border bg-muted/40 md:w-72",
                dragOver === stage.id && "border-primary bg-primary/5",
              )}
            >
              <header className="flex items-baseline justify-between gap-2 px-3 pt-3 pb-2">
                <h2 className="truncate text-sm font-semibold">
                  {stage.name} <span className="font-normal text-muted-foreground">({stageJobs.length})</span>
                </h2>
                {total > 0 ? <span className="text-xs font-medium text-muted-foreground">{formatCents(total)}</span> : null}
              </header>
              <ul className="grid min-h-24 content-start gap-2 px-2 pb-2">
                {stageJobs.map((job) => (
                  <li key={job.id}>
                    <Link
                      href={`/jobs/${job.id}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, job.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className="block rounded-lg border bg-background p-3 shadow-xs hover:border-primary/40"
                    >
                      <JobCardContent job={job} ownerName={job.owner_user_id ? ownerNames[job.owner_user_id] : undefined} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
