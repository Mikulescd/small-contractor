import { describe, expect, it } from "vitest";

import { inspectionSchema, visitSchema } from "./schedule";

const visit = { startDate: "2027-01-05", endDate: "", arrivalTime: "", crewId: "", notes: "" };
const inspection = { customerDate: "", finalDate: "", finalTime: "", inspectorUserId: "" };

describe("visitSchema", () => {
  it("needs only a start date", () => {
    expect(visitSchema.safeParse(visit).success).toBe(true);
    expect(visitSchema.safeParse({ ...visit, startDate: "" }).success).toBe(false);
  });
  it("refuses an end before the start, or a very long visit", () => {
    expect(visitSchema.safeParse({ ...visit, endDate: "2027-01-05" }).success).toBe(true);
    expect(visitSchema.safeParse({ ...visit, endDate: "2027-01-04" }).success).toBe(false);
    expect(visitSchema.safeParse({ ...visit, endDate: "2027-03-05" }).success).toBe(true); // 60 days
    expect(visitSchema.safeParse({ ...visit, endDate: "2027-03-06" }).success).toBe(false);
  });
  it("checks the time", () => {
    expect(visitSchema.safeParse({ ...visit, arrivalTime: "07:30" }).success).toBe(true);
    expect(visitSchema.safeParse({ ...visit, arrivalTime: "25:00" }).success).toBe(false);
  });
});

describe("inspectionSchema", () => {
  it("everything is optional, but a time needs a date", () => {
    expect(inspectionSchema.safeParse(inspection).success).toBe(true);
    expect(inspectionSchema.safeParse({ ...inspection, finalTime: "10:00" }).success).toBe(false);
    expect(inspectionSchema.safeParse({ ...inspection, finalTime: "10:00", finalDate: "2027-01-12" }).success).toBe(true);
  });
});
