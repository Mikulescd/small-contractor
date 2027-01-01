"use client";

import { TrashIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { addHoliday, removeHoliday, saveCancelPeriod } from "@/app/(app)/settings/contract-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/agreements/fields";
import type { CancelSettings } from "@/lib/contracts/templates";

import { SettingSwitch } from "./setting-switch";

/** How long customers have to cancel after Owner 1 signs, counted in business days. */
export function CancelPeriod({ settings }: { settings: CancelSettings }) {
  const [days, setDays] = useState(settings.days);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-3">
      <SelectField
        id="cancelDays"
        label="Customers can cancel for"
        value={days}
        disabled={pending}
        onChange={(e) => {
          const next = Number(e.target.value);
          const before = days;
          setDays(next);
          setError(null);
          startTransition(async () => {
            const result = await saveCancelPeriod(next, !settings.skipSaturday);
            if (result?.error) {
              setError(result.error);
              setDays(before);
            }
          });
        }}
      >
        {Array.from({ length: 11 }, (_, d) => (
          <option key={d} value={d}>
            {d} business {d === 1 ? "day" : "days"}
          </option>
        ))}
      </SelectField>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <SettingSwitch
        label="Saturdays count as business days"
        on={!settings.skipSaturday}
        onChange={(next) => saveCancelPeriod(days, next)}
      />
      <Holidays holidays={settings.holidays} />
    </div>
  );
}

function Holidays({ holidays }: { holidays: CancelSettings["holidays"] }) {
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ error: string } | undefined>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
      else after?.();
    });
  }

  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">Holidays (not business days)</p>
      <p className="text-sm text-muted-foreground">
        Each year starts with the US federal holidays, on the days they&apos;re observed. Remove any you work, and add your own.
      </p>
      <ul className="grid gap-1" aria-label="Holidays">
        {holidays.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              <span className="font-medium">{formatDate(h.day)}</span> · {h.name}
            </span>
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="w-12 px-0"
              aria-label={`Remove ${h.name} ${h.day}`}
              disabled={pending}
              onClick={() => run(() => removeHoliday(h.id))}
            >
              <TrashIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 rounded-lg border p-3">
        <FormField id="holidayDay" label="Date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <FormField id="holidayName" label="Holiday name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Button
          type="button"
          size="touch"
          disabled={pending}
          onClick={() =>
            run(
              () => addHoliday({ day, name }),
              () => {
                setDay("");
                setName("");
              },
            )
          }
        >
          Add holiday
        </Button>
      </div>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
