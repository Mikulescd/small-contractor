import { z } from "zod";

import { MAX_REMINDER_DAYS, REMINDER_TIMES, TIME_ZONE_IDS } from "@/lib/crews/reminders";
import { MAX_TEXT_LENGTH, unknownDetail } from "@/lib/schedule/texts";
import { email, phone } from "@/lib/validation/contact";

export const crewNameSchema = z.object({
  name: z.string().trim().min(1, "Enter a crew name").max(60, "Crew name is too long"),
});
export type CrewNameInput = z.infer<typeof crewNameSchema>;

/** Someone on a crew who doesn't log in. They need a phone or an email so they can be told about jobs. */
export const crewWorkerSchema = z
  .object({
    name: z.string().trim().min(1, "Enter their name").max(100, "Name is too long"),
    phone,
    email: email.refine((v) => v.length <= 254, "Email is too long"),
  })
  .refine((v) => v.phone || v.email, { path: ["phone"], message: "Enter a phone number or an email" });
export type CrewWorkerInput = z.infer<typeof crewWorkerSchema>;

export const crewReminderSchema = z.object({
  daysBefore: z.number().int().min(0).max(MAX_REMINDER_DAYS),
  time: z.enum(REMINDER_TIMES as [string, ...string[]]),
});
export type CrewReminderInput = z.infer<typeof crewReminderSchema>;

export const textWordingSchema = z
  .string()
  .trim()
  .min(1, "Write a message first")
  .max(MAX_TEXT_LENGTH, "Message is too long")
  .superRefine((v, ctx) => {
    const unknown = unknownDetail(v);
    if (unknown) ctx.addIssue({ code: "custom", message: `${unknown} isn't a job detail. Use the buttons to add one.` });
  });

export const timeZoneSchema = z.enum(TIME_ZONE_IDS);
