/**
 * Calendar days as "YYYY-MM-DD" strings. A work day is the same day wherever it's viewed from, so
 * everything here works in UTC and never goes through the viewer's time zone.
 */
const DAY_MS = 86_400_000;
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value) && !Number.isNaN(ms(value)) && iso(ms(value)) === value;
}

export const addDays = (day: string, n: number) => iso(ms(day) + n * DAY_MS);
/** Whole days from a to b: 0 when they're the same day. */
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY_MS);
/** 0 = Sunday */
export const weekday = (day: string) => new Date(ms(day)).getUTCDay();
export const isWeekend = (day: string) => weekday(day) % 6 === 0;

const range = (first: string, count: number) => Array.from({ length: count }, (_, i) => addDays(first, i));

/** Sunday to Saturday around this day. */
export const weekDays = (day: string) => range(addDays(day, -weekday(day)), 7);

/** Whole weeks covering this day's month. */
export function monthDays(day: string): string[] {
  const first = `${day.slice(0, 7)}-01`;
  const start = addDays(first, -weekday(first));
  const last = addDays(addMonths(first, 1), -1);
  return range(start, Math.ceil((daysBetween(start, last) + 1) / 7) * 7);
}

/** The first of the month n months away. */
export function addMonths(day: string, n: number): string {
  return iso(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + n, 1));
}

/** Today's date in a time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(ms(day)).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

/** "Mon, Jan 5" */
export const formatDay = (day: string) => format(day, { weekday: "short", month: "short", day: "numeric" });
/** "Monday, January 5" */
export const formatLongDay = (day: string) => format(day, { weekday: "long", month: "long", day: "numeric" });
/** "January 2027" */
export const formatMonth = (day: string) => format(day, { month: "long", year: "numeric" });
/** "Mon, Jan 5 – Wed, Jan 7", or one day */
export const formatDays = (start: string, end: string) =>
  start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`;

/** Sentence about weekend days in this range, or null. */
export function weekendWarning(start: string, end: string): string | null {
  const days = range(start, daysBetween(start, end) + 1).filter(isWeekend);
  if (days.length === 0) return null;
  const shown = days.slice(0, 2).map(formatDay).join(" and ");
  return `This includes the weekend: ${shown}${days.length > 2 ? " and more" : ""}.`;
}

/** Sentence for another visit the crew already has in this range. */
export function bookingWarning(crew: string, b: { start_date: string; end_date: string; job_title: string | null }): string {
  return `${crew} is already booked ${formatDays(b.start_date, b.end_date)} on ${b.job_title ?? "another job"}.`;
}
