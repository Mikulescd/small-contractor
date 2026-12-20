import { z } from "zod";

import { JOB_TYPES } from "@/lib/jobs/constants";
import { parseMoneyToCents } from "@/lib/money";

const uuid = z.uuid("Pick an option");
const optionalUuid = z.union([z.literal(""), z.uuid()]);
const optionalText = (max: number, label: string) => z.string().trim().max(max, `${label} is too long`);
const money = (label: string) =>
  z.string().refine((v) => parseMoneyToCents(v) !== undefined, `Enter ${label} like 12500 or 12,500.00`);

export const jobSchema = z
  .object({
    contactId: uuid,
    propertyId: optionalUuid,
    title: optionalText(200, "Title"),
    jobType: z.enum(JOB_TYPES),
    isInsurance: z.boolean(),
    estimatedValue: money("an amount"),
    ownerUserId: optionalUuid,
    /** "" (the owners), "role:admin", "role:office" or "user:<uuid>" */
    textSender: z.string().regex(/^(role:(admin|office)|user:[0-9a-f-]{36})?$/i, "Pick an option"),
    insuranceCarrier: optionalText(100, "Carrier"),
    claimNumber: optionalText(100, "Claim number"),
    policyNumber: optionalText(100, "Policy number"),
    adjusterName: optionalText(100, "Adjuster name"),
    adjusterPhone: optionalText(30, "Adjuster phone"),
    deductible: money("a deductible"),
    dateOfLoss: z.union([z.literal(""), z.iso.date("Enter a valid date")]),
  })
  .superRefine((v, ctx) => {
    const validDate = z.iso.date().safeParse(v.dateOfLoss).success;
    if (validDate && v.dateOfLoss > new Date().toISOString().slice(0, 10)) {
      ctx.addIssue({ code: "custom", path: ["dateOfLoss"], message: "Date of loss can't be in the future" });
    }
  });
export type JobInput = z.infer<typeof jobSchema>;

export const EMPTY_JOB: Omit<JobInput, "contactId"> = {
  propertyId: "",
  title: "",
  jobType: "replacement",
  isInsurance: false,
  estimatedValue: "",
  ownerUserId: "",
  textSender: "",
  insuranceCarrier: "",
  claimNumber: "",
  policyNumber: "",
  adjusterName: "",
  adjusterPhone: "",
  deductible: "",
  dateOfLoss: "",
};

export const noteSchema = z.object({
  body: z.string().trim().min(1, "Write a note first").max(5000, "Note is too long"),
});
export type NoteInput = z.infer<typeof noteSchema>;

export const moveStageSchema = z.object({
  stageId: z.uuid(),
  lostReason: optionalText(500, "Reason"),
});
