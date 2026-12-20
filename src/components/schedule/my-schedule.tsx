import { MapPinIcon } from "lucide-react";
import Link from "next/link";

import { formatAddress, mapsUrl } from "@/lib/contacts/format";
import { formatClock } from "@/lib/crews/reminders";
import { daysBetween, formatDay, formatDays } from "@/lib/schedule/dates";
import type { ScheduledInspection, ScheduledVisit } from "@/lib/schedule/queries";
import type { TextDraft } from "@/lib/schedule/texts";

import { TextButtons } from "./text-buttons";

type Item = Pick<ScheduledVisit, "jobId" | "title" | "customer" | "address" | "notes"> & {
  key: string;
  start: string;
  when: string;
  detail: string;
  texts: TextDraft[];
};

type Props = {
  today: string;
  visits: ScheduledVisit[];
  inspections: ScheduledInspection[];
  crewNames: Record<string, string>;
  /** Texts to the crews I lead, by visit id. */
  texts: Record<string, TextDraft[]>;
};

/** What I'm on today and next, with directions. */
export function MySchedule({ today, visits, inspections, crewNames, texts }: Props) {
  const items: Item[] = [
    ...visits.map((v) => {
      const length = daysBetween(v.startDate, v.endDate) + 1;
      const started = v.startDate <= today;
      const dayOf = length > 1 ? `Day ${daysBetween(v.startDate, today) + 1} of ${length}` : "";
      return {
        ...v,
        key: v.id,
        start: v.startDate,
        when: started ? dayOf : formatDays(v.startDate, v.endDate),
        detail: [v.crewId && crewNames[v.crewId], v.arrivalTime && `Arrive ${formatClock(v.arrivalTime)}`]
          .filter(Boolean)
          .join(" · "),
        texts: texts[v.id] ?? [],
      };
    }),
    ...inspections.map((i) => ({
      ...i,
      key: `${i.jobId}-${i.kind}`,
      start: i.date,
      when: i.date === today ? "" : formatDay(i.date),
      detail: i.time ? `Final inspection · ${formatClock(i.time)}` : "Final inspection",
      notes: null,
      texts: [],
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="grid grid-cols-1 gap-8 md:max-w-xl">
      <Group
        title="Today"
        day={formatDay(today)}
        empty="Nothing scheduled today."
        items={items.filter((i) => i.start <= today)}
      />
      <Group title="Coming up" empty="Nothing else scheduled yet." items={items.filter((i) => i.start > today)} />
    </div>
  );
}

function Group({ title, day, empty, items }: { title: string; day?: string; empty: string; items: Item[] }) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-3">
      <h2 className="text-lg font-semibold">
        {title}
        {day ? <span className="font-normal text-muted-foreground"> · {day}</span> : null}
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {items.map((i) => (
            <li key={i.key} className="grid grid-cols-1 gap-3 rounded-xl border p-4">
              <div className="grid grid-cols-1 gap-1 text-sm">
                {i.when ? <p className="font-medium text-primary">{i.when}</p> : null}
                <p className="text-base font-medium break-words">{i.title}</p>
                {i.customer ? <p className="break-words">{i.customer}</p> : null}
                {i.detail ? <p className="break-words text-muted-foreground">{i.detail}</p> : null}
                {i.address ? <p className="break-words">{formatAddress(i.address)}</p> : null}
                {i.notes ? <p className="break-words whitespace-pre-wrap">{i.notes}</p> : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={`/jobs/${i.jobId}`}
                  className="flex h-12 items-center justify-center rounded-lg border font-medium hover:bg-muted/50"
                >
                  Open job
                </Link>
                {i.address ? (
                  <a
                    href={mapsUrl(i.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-12 items-center justify-center gap-2 rounded-lg border font-medium hover:bg-muted/50"
                  >
                    <MapPinIcon className="size-4" aria-hidden />
                    Directions
                  </a>
                ) : null}
              </div>
              <TextButtons drafts={i.texts} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
