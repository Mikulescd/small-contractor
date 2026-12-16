"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

const FORMATS = {
  datetime: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  date: { month: "short", day: "numeric", year: "numeric" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * Shows a timestamp in the viewer's own time zone. The server doesn't know it, so the
 * text fills in right after the page loads (no hydration mismatch).
 */
export function LocalTime({ iso, format = "datetime" }: { iso: string; format?: keyof typeof FORMATS }) {
  const text = useSyncExternalStore(
    noopSubscribe,
    () => new Date(iso).toLocaleString(undefined, FORMATS[format]),
    () => null,
  );
  return <time dateTime={iso}>{text ?? " "}</time>;
}
