/** When crew reminders go out. Keep in step with the checks in migration 0016. */
export type CrewReminder = { id: string; daysBefore: number; time: string };

export const MAX_REMINDER_DAYS = 14;
export const MAX_REMINDERS = 10;

export const TIME_ZONES = [
  { id: "America/New_York", label: "Eastern" },
  { id: "America/Chicago", label: "Central" },
  { id: "America/Denver", label: "Mountain" },
  { id: "America/Phoenix", label: "Arizona" },
  { id: "America/Los_Angeles", label: "Pacific" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
  { id: "America/Puerto_Rico", label: "Puerto Rico" },
] as const;
export const TIME_ZONE_IDS = TIME_ZONES.map((z) => z.id);

/** "00:00", "00:30" … "23:30" */
export const REMINDER_TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
);

/** "18:00" → "6:00 PM" */
export function formatClock(time: string): string {
  const [h, m] = time.split(":");
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? "AM" : "PM"}`;
}

export function daysBeforeLabel(days: number): string {
  if (days === 0) return "The same day";
  return days === 1 ? "1 day before" : `${days} days before`;
}
