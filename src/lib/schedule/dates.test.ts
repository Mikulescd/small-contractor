import { describe, expect, it } from "vitest";

import { addDays, addMonths, bookingWarning, formatDays, isDay, isWeekend, monthDays, todayIn, weekDays, weekendWarning } from "./dates";

describe("days", () => {
  it("accepts only real dates", () => {
    expect(isDay("2028-02-29")).toBe(true);
    for (const bad of ["2027-02-29", "2027-13-01", "2027-1-5", "0027-01-05", "", undefined]) expect(isDay(bad)).toBe(false);
  });
  it("steps across months, years and clock changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-14", 1)).toBe("2027-03-15");
    expect(addMonths("2026-12-20", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", -1)).toBe("2026-12-01");
  });
  it("weeks run Sunday to Saturday", () => {
    const week = weekDays("2027-01-06");
    expect([week[0], week[6]]).toEqual(["2027-01-03", "2027-01-09"]);
    expect(week.filter(isWeekend)).toEqual(["2027-01-03", "2027-01-09"]);
  });
  it("months are whole weeks", () => {
    const days = monthDays("2027-01-20");
    expect([days[0], days.at(-1), days.length]).toEqual(["2026-12-27", "2027-02-06", 42]);
    expect(monthDays("2026-02-10")).toHaveLength(28); // starts on a Sunday, 28 days
  });
  it("today depends on the time zone", () => {
    const now = new Date("2027-01-06T03:00:00Z");
    expect(todayIn("America/Denver", now)).toBe("2027-01-05");
    expect(todayIn("UTC", now)).toBe("2027-01-06");
  });
});

describe("words", () => {
  it("shows one day or a range", () => {
    expect(formatDays("2027-01-05", "2027-01-05")).toBe("Tue, Jan 5");
    expect(formatDays("2027-01-05", "2027-01-07")).toBe("Tue, Jan 5 – Thu, Jan 7");
  });
  it("warns about weekend days only", () => {
    expect(weekendWarning("2027-01-04", "2027-01-08")).toBeNull();
    expect(weekendWarning("2027-01-08", "2027-01-11")).toBe("This includes the weekend: Sat, Jan 9 and Sun, Jan 10.");
    expect(weekendWarning("2027-01-08", "2027-01-18")).toMatch(/and more\.$/);
  });
  it("leaves out the title of a job the person can't see", () => {
    const b = { start_date: "2027-01-05", end_date: "2027-01-05", job_title: null };
    expect(bookingWarning("Crew A", b)).toBe("Crew A is already booked Tue, Jan 5 on another job.");
  });
});
