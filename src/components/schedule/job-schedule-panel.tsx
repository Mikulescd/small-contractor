"use client";

import { CalendarPlusIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { deleteVisit } from "@/app/(app)/calendar/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { formatClock } from "@/lib/crews/reminders";
import { formatDay, formatDays } from "@/lib/schedule/dates";
import type { JobSchedule } from "@/lib/schedule/queries";
import type { TextDraft } from "@/lib/schedule/texts";

import { InspectionForm } from "./inspection-form";
import { TextButtons } from "./text-buttons";
import { VisitForm, type CrewOption } from "./visit-form";

type Props = {
  jobId: string;
  schedule: JobSchedule;
  crews: CrewOption[];
  /** The job's only crew, offered first for new dates. */
  defaultCrewId: string | null;
  members: { userId: string; name: string }[];
  salesRep: string | null;
  canSchedule: boolean;
  /** Texts I may open, by visit id. */
  texts: Record<string, TextDraft[]>;
};

/** Work dates and inspections on the job page. Everyone who sees the job sees them. */
export function JobSchedulePanel({ jobId, schedule, crews, defaultCrewId, members, salesRep, canSchedule, texts }: Props) {
  const [open, setOpen] = useState<string | null>(null); // a visit id, "new" or "inspections"
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { visits, inspection } = schedule;
  const close = () => setOpen(null);
  const inspector = inspection.inspectorUserId
    ? (members.find((m) => m.userId === inspection.inspectorUserId)?.name ?? "a teammate")
    : salesRep;

  function remove(visitId: string, dates: string) {
    if (!window.confirm(`Remove the work dates ${dates}?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteVisit(visitId);
      if (result) setError(result.error);
    });
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {visits.length === 0 ? (
        open !== "new" ? (
          <p className="text-sm text-muted-foreground">No work dates yet.</p>
        ) : null
      ) : (
        <ul className="grid grid-cols-1 gap-2" aria-label="Work dates">
          {visits.map((v) => {
            const dates = formatDays(v.startDate, v.endDate);
            return (
              <li key={v.id} id={`visit-${v.id}`} aria-label={dates} className="grid scroll-mt-4 grid-cols-1 gap-3 rounded-xl border p-4">
                {open === v.id ? (
                  <VisitForm jobId={jobId} crews={crews} visit={v} onDone={close} />
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-1 text-sm">
                      <p className="text-base font-medium">{dates}</p>
                      <p className="break-words text-muted-foreground">
                        {crews.find((c) => c.id === v.crewId)?.name ?? "No crew yet"}
                        {v.arrivalTime ? ` · Arrive ${formatClock(v.arrivalTime)}` : ""}
                      </p>
                      {v.notes ? <p className="break-words whitespace-pre-wrap">{v.notes}</p> : null}
                    </div>
                    <TextButtons drafts={texts[v.id] ?? []} />
                    {canSchedule ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setOpen(v.id)}>
                          Change
                        </Button>
                        <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => remove(v.id, dates)}>
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}

      {open === "new" ? (
        <div className="rounded-xl border p-4">
          <VisitForm jobId={jobId} crews={crews} defaults={{ crewId: defaultCrewId }} onDone={close} />
        </div>
      ) : canSchedule ? (
        <Button type="button" size="touch" onClick={() => setOpen("new")}>
          <CalendarPlusIcon aria-hidden />
          Add work dates
        </Button>
      ) : null}

      {open === "inspections" ? (
        <div className="rounded-xl border p-4">
          <InspectionForm jobId={jobId} inspection={inspection} members={members} salesRep={salesRep} onDone={close} />
        </div>
      ) : (
        <div className="grid gap-3 rounded-xl border p-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Customer self-inspection</dt>
              <dd className="font-medium">{inspection.customerDate ? formatDay(inspection.customerDate) : "—"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Final inspection</dt>
              <dd className="font-medium break-words">
                {inspection.finalDate ? (
                  <>
                    {formatDay(inspection.finalDate)}
                    {inspection.finalTime ? `, ${formatClock(inspection.finalTime)}` : ""}
                    {inspector ? <span className="block text-sm font-normal text-muted-foreground">With {inspector}</span> : null}
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
          {canSchedule ? (
            <Button type="button" variant="outline" size="touch" onClick={() => setOpen("inspections")}>
              {inspection.customerDate || inspection.finalDate ? "Change inspections" : "Set inspections"}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
