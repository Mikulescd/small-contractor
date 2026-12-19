"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { addCrewReminder, removeCrewReminder, setTimeZone } from "@/app/(app)/settings/reminder-actions";
import { FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import {
  daysBeforeLabel,
  formatClock,
  MAX_REMINDER_DAYS,
  MAX_REMINDERS,
  REMINDER_TIMES,
  TIME_ZONES,
  type CrewReminder,
} from "@/lib/crews/reminders";

/** Every change saves right away. */
export function CrewReminders({ reminders, timeZone }: { reminders: CrewReminder[]; timeZone: string | null }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState("1");
  const [time, setTime] = useState("18:00");

  function run(action: () => Promise<{ error: string } | undefined>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid gap-2">
        <SelectField
          id="timeZone"
          label="Time zone"
          value={timeZone ?? ""}
          disabled={pending}
          onChange={(e) => {
            const zone = e.target.value;
            run(() => setTimeZone(zone));
          }}
        >
          {timeZone ? null : <option value="">Choose a time zone…</option>}
          {TIME_ZONES.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </SelectField>
        {timeZone ? null : (
          <p className="text-sm text-muted-foreground">Reminders can&apos;t go out until you choose a time zone.</p>
        )}
      </div>

      <div className="grid gap-2">
        <h3 className="font-medium">When to remind crews</h3>
        {reminders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reminders. Crews won&apos;t be reminded about upcoming days.</p>
        ) : (
          <ul className="grid gap-2" aria-label="Crew reminders">
            {reminders.map((r) => {
              const label = `${daysBeforeLabel(r.daysBefore)} at ${formatClock(r.time)}`;
              return (
                <li key={r.id} className="flex min-h-12 items-center justify-between gap-2 rounded-lg border pl-4">
                  <span>{label}</span>
                  <button
                    type="button"
                    aria-label={`Remove reminder: ${label}`}
                    disabled={pending}
                    onClick={() => run(() => removeCrewReminder(r.id))}
                    className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-muted"
                  >
                    <XIcon className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {reminders.length < MAX_REMINDERS ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="reminderDays" label="Day" value={days} onChange={(e) => setDays(e.target.value)}>
              {Array.from({ length: MAX_REMINDER_DAYS + 1 }, (_, d) => (
                <option key={d} value={d}>
                  {daysBeforeLabel(d)}
                </option>
              ))}
            </SelectField>
            <SelectField id="reminderTime" label="Time" value={time} onChange={(e) => setTime(e.target.value)}>
              {REMINDER_TIMES.map((t) => (
                <option key={t} value={t}>
                  {formatClock(t)}
                </option>
              ))}
            </SelectField>
          </div>
          <Button
            type="button"
            size="touch"
            disabled={pending}
            onClick={() => run(() => addCrewReminder({ daysBefore: Number(days), time }))}
          >
            Add reminder
          </Button>
        </div>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
