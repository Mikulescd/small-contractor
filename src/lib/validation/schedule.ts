import { z } from "zod";

import { daysBetween, isDay } from "@/lib/schedule/dates";

export const MAX_VISIT_DAYS = 60;

const day = (message: string) => z.string().refine(isDay, message);
const optionalDay = z.string().refine((v) => v === "" || isDay(v), "Enter a valid date");
const optionalTime = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Enter a valid time");
const optionalUuid = z.union([z.literal(""), z.uuid()]);

export const visitSchema = z
  .object({
    startDate: day("Pick a start date"),
    endDate: optionalDay, // blank = one day
    arrivalTime: optionalTime,
    crewId: optionalUuid,
    notes: z.string().trim().max(1000, "Notes are too long"),
  })
  .superRefine((v, ctx) => {
    if (!isDay(v.startDate) || !isDay(v.endDate)) return;
    const length = daysBetween(v.startDate, v.endDate);
    const message =
      length < 0
        ? "The end can't be before the start"
        : length >= MAX_VISIT_DAYS
          ? `Keep it under ${MAX_VISIT_DAYS} days, or add another visit`
          : null;
    if (message) ctx.addIssue({ code: "custom", path: ["endDate"], message });
  });
export type VisitInput = z.infer<typeof visitSchema>;

export const inspectionSchema = z
  .object({
    customerDate: optionalDay,
    finalDate: optionalDay,
    finalTime: optionalTime,
    inspectorUserId: optionalUuid, // blank = the job's sales rep
  })
  .refine((v) => !v.finalTime || v.finalDate, { path: ["finalDate"], message: "Pick a date for the final inspection" });
export type InspectionInput = z.infer<typeof inspectionSchema>;
