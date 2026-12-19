"use client";

import { ClipboardCheckIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";

import { moveVisit } from "@/app/(app)/calendar/actions";
import { FormMessage } from "@/components/form-field";
import { formatClock } from "@/lib/crews/reminders";
import { addDays, daysBetween, formatDay, isWeekend } from "@/lib/schedule/dates";
import type { JobNeedingDates, ScheduledInspection, ScheduledVisit } from "@/lib/schedule/queries";
import { cn } from "@/lib/utils";

import { VisitForm, type CrewOption } from "./visit-form";

const DRAG_VISIT = "application/x-crm-visit";
const DRAG_JOB = "application/x-crm-job-dates";
const CREW_COLORS = [
  "border-l-blue-500",
  "border-l-emerald-500",
  "border-l-amber-500",
  "border-l-rose-500",
  "border-l-violet-500",
  "border-l-cyan-500",
];

type Props = {
  view: "week" | "month";
  days: string[];
  /** "2027-01" */
  month: string;
  today: string;
  visits: ScheduledVisit[];
  inspections: ScheduledInspection[];
  needDates: JobNeedingDates[];
  crews: CrewOption[];
  names: Record<string, string>;
  canSchedule: boolean;
  /** Month view: link to the week holding each day, keeping the crew filter. */
  weekHrefs: Record<string, string>;
};

/**
 * Week: a list of days on phones, seven columns on computers. Month: counts on phones (tap a day to
 * open its week), job names on computers. Dragging works on computers only; on phones people tap a
 * job to pick its dates.
 */
export function CalendarGrid(props: Props) {
  const { view, days, month, today, visits, inspections, needDates, crews, names, canSchedule, weekHrefs } = props;
  const [shown, applyMove] = useOptimistic(visits, (state, m: { id: string; start: string }) =>
    state.map((v) =>
      v.id === m.id ? { ...v, startDate: m.start, endDate: addDays(m.start, daysBetween(v.startDate, v.endDate)) } : v,
    ),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ job: JobNeedingDates; startDate?: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const text = view === "month" ? "truncate" : "break-words";
  // Month boxes are narrow, and job titles often start the same ("Replacement – …").
  const label = (x: { title: string; customer: string | null }) => (view === "month" ? (x.customer ?? x.title) : x.title);
  const crewName = (id: string | null) => (id ? (crews.find((c) => c.id === id)?.name ?? "Crew") : "No crew yet");
  const color = (id: string | null) =>
    id ? CREW_COLORS[Math.max(0, crews.findIndex((c) => c.id === id)) % CREW_COLORS.length] : "border-l-muted-foreground/40";

  function pick(job: JobNeedingDates, startDate?: string) {
    setError(null);
    setPicking({ job, startDate });
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  function move(visitId: string, start: string) {
    const visit = visits.find((v) => v.id === visitId);
    if (!visit || visit.startDate === start) return;
    setError(null);
    startTransition(async () => {
      applyMove({ id: visitId, start });
      let result = await moveVisit(visitId, start);
      if (result && "warnings" in result) {
        if (!window.confirm(`${result.warnings.join("\n")}\n\nMove it anyway?`)) return;
        result = await moveVisit(visitId, start, true);
      }
      if (result && "error" in result) setError(result.error);
    });
  }

  function drop(day: string, data: DataTransfer) {
    setDragOver(null);
    const job = needDates.find((j) => j.id === data.getData(DRAG_JOB));
    if (job) pick(job, day);
    // Dragged by one of its later days: keep that day under the pointer.
    const [visitId, offset] = data.getData(DRAG_VISIT).split("|");
    if (visitId) move(visitId, addDays(day, -Number(offset)));
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}

      {needDates.length > 0 ? (
        <section aria-labelledby="need-dates-heading" className="grid grid-cols-1 gap-2">
          <h2 id="need-dates-heading" className="font-semibold">
            Needs dates ({needDates.length})
          </h2>
          <ul aria-label="Jobs that need dates" className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
            {needDates.map((j) => (
              <li key={j.id} className="shrink-0">
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_JOB, j.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => pick(j)}
                  className="grid min-h-12 w-56 content-center rounded-lg border bg-background px-3 py-2 text-left text-sm hover:border-primary/40"
                >
                  <span className="truncate font-medium">{j.title}</span>
                  {j.customer ? <span className="truncate text-muted-foreground">{j.customer}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div ref={formRef} className="scroll-mt-4 empty:hidden">
        {picking ? (
          <section
            aria-label={`Dates for ${picking.job.title}`}
            className="grid grid-cols-1 gap-3 rounded-xl border p-4 lg:max-w-2xl"
          >
            <h2 className="font-semibold break-words">{picking.job.title}</h2>
            <VisitForm
              key={`${picking.job.id}|${picking.startDate ?? ""}`}
              jobId={picking.job.id}
              crews={crews}
              defaults={{ startDate: picking.startDate, crewId: picking.job.crewId }}
              onDone={() => setPicking(null)}
            />
          </section>
        ) : null}
      </div>

      {view === "month" ? (
        <div aria-hidden className="-mb-3 grid grid-cols-7 text-center text-xs font-medium text-muted-foreground lg:px-3 lg:text-left">
          {days.slice(0, 7).map((d) => (
            <span key={d}>{formatDay(d).slice(0, 3)}</span>
          ))}
        </div>
      ) : null}
      <ol
        aria-label={view === "week" ? "Week" : "Month"}
        className={cn(
          "grid gap-px overflow-hidden rounded-xl border bg-border",
          view === "week" ? "grid-cols-1 lg:grid-cols-7" : "grid-cols-7",
        )}
      >
        {days.map((day) => {
          const work = shown.filter((v) => v.startDate <= day && v.endDate >= day);
          const checks = inspections.filter((i) => i.date === day);
          const count = work.length + checks.length;
          return (
            <li
              key={day}
              aria-label={formatDay(day)}
              aria-current={day === today ? "date" : undefined}
              onDragOver={(e) => {
                if (!canSchedule || !e.dataTransfer.types.some((t) => t === DRAG_VISIT || t === DRAG_JOB)) return;
                e.preventDefault();
                setDragOver(day);
              }}
              onDragLeave={() => setDragOver((d) => (d === day ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                drop(day, e.dataTransfer);
              }}
              className={cn(
                "relative min-w-0",
                isWeekend(day) ? "bg-muted" : "bg-background",
                view === "month" && "min-h-14 lg:min-h-28",
                view === "week" && "lg:min-h-64",
                dragOver === day && "ring-2 ring-primary ring-inset",
              )}
            >
              {view === "week" ? (
                <h3 className={cn("px-3 pt-3 text-sm font-semibold", day === today && "text-primary")}>
                  {formatDay(day)}
                  {day === today ? " · Today" : ""}
                </h3>
              ) : (
                <Link
                  href={weekHrefs[day]}
                  aria-label={`${formatDay(day)}, ${count} scheduled`}
                  // On phones the whole cell is the link; on computers the cell also holds job links.
                  className="absolute inset-0 grid content-start justify-items-center gap-1 pt-2 text-sm lg:static lg:justify-items-start lg:px-2"
                >
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full",
                      day.slice(0, 7) !== month && "text-muted-foreground/60",
                      day === today && "bg-primary font-semibold text-primary-foreground",
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {count > 0 ? (
                    <span className="rounded-full bg-primary/15 px-1.5 text-xs font-medium lg:hidden">{count}</span>
                  ) : null}
                </Link>
              )}
              {view === "week" && count === 0 ? (
                <p className="px-3 pt-1 pb-3 text-sm text-muted-foreground lg:hidden">Nothing scheduled</p>
              ) : (
                <ul className={cn("grid grid-cols-1 gap-1.5 p-2", view === "month" && "hidden lg:grid")}>
                  {work.map((v) => (
                    <li key={v.id} className="min-w-0">
                      <Link
                        href={`/jobs/${v.jobId}`}
                        draggable={canSchedule}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DRAG_VISIT, `${v.id}|${daysBetween(v.startDate, day)}`);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        className={cn(
                          "block rounded-md border border-l-4 bg-background px-2 py-1.5 text-sm shadow-xs hover:border-primary/40",
                          color(v.crewId),
                        )}
                      >
                        <span className={cn("block font-medium", text)}>{label(v)}</span>
                        <span className={cn("block text-xs text-muted-foreground", text)}>
                          {crewName(v.crewId)}
                          {v.arrivalTime ? ` · ${formatClock(v.arrivalTime)}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                  {checks.map((i) => (
                    <li key={`${i.jobId}-${i.kind}`} className="min-w-0">
                      <Link
                        href={`/jobs/${i.jobId}`}
                        className="block rounded-md border border-dashed bg-background px-2 py-1.5 text-sm hover:border-primary/40"
                      >
                        <span className={cn("block font-medium", text)}>
                          <ClipboardCheckIcon className="mr-1 inline size-3.5" aria-hidden />
                          {label(i)}
                        </span>
                        <span className={cn("block text-xs text-muted-foreground", text)}>
                          {i.kind === "customer"
                            ? "Customer self-inspection"
                            : ["Final inspection", i.time && formatClock(i.time), i.inspectorId && names[i.inspectorId]]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
