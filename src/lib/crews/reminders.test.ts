import { describe, expect, it } from "vitest";

import { crewReminderSchema, timeZoneSchema } from "@/lib/validation/crew";

import { daysBeforeLabel, formatClock, REMINDER_TIMES } from "./reminders";

describe("reminder labels", () => {
  it("shows 12-hour times", () => {
    expect(["00:00", "07:00", "12:30", "18:00"].map(formatClock)).toEqual(["12:00 AM", "7:00 AM", "12:30 PM", "6:00 PM"]);
  });
  it("names the day", () => {
    expect([0, 1, 2].map(daysBeforeLabel)).toEqual(["The same day", "1 day before", "2 days before"]);
  });
  it("offers every half hour", () => {
    expect(REMINDER_TIMES).toHaveLength(48);
    expect([REMINDER_TIMES[0], REMINDER_TIMES[47]]).toEqual(["00:00", "23:30"]);
  });
});

describe("reminder input", () => {
  it("accepts 0 to 14 days on the half hour", () => {
    expect(crewReminderSchema.safeParse({ daysBefore: 0, time: "07:30" }).success).toBe(true);
    for (const bad of [
      { daysBefore: 15, time: "07:30" },
      { daysBefore: -1, time: "07:30" },
      { daysBefore: 1.5, time: "07:30" },
      { daysBefore: 1, time: "07:10" },
    ]) {
      expect(crewReminderSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("accepts only listed time zones", () => {
    expect(timeZoneSchema.safeParse("America/Denver").success).toBe(true);
    expect(timeZoneSchema.safeParse("Mars/Base").success).toBe(false);
  });
});
