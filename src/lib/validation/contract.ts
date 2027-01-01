import { z } from "zod";

import { DEDUCTIBLE_TIMINGS } from "@/lib/contracts/ready";
import { parseMoneyToCents } from "@/lib/money";
import { email, phone } from "@/lib/validation/contact";

const AMOUNT_RE = /^\d{1,7}(\.\d{1,2})?$/;
const date = z.union([z.literal(""), z.iso.date("Enter a valid date")]);

/** One item on the scope list, as the rep fills it in on the job. */
export const scopeAnswerSchema = z.object({
  itemId: z.uuid(),
  picked: z.boolean(),
  choice: z.string().max(40),
  amount: z.string().trim().refine((v) => v === "" || AMOUNT_RE.test(v), "Enter a number like 2 or 2.5"),
  detail: z.string().trim().max(200, "Keep it to 200 characters"),
});

export const contractDetailsSchema = z
  .object({
    owner2Name: z.string().trim().max(120, "Name is too long"),
    owner2Phone: phone,
    owner2Email: email.refine((v) => v.length <= 254, "Email is too long"),
    deductibleTiming: z.union([z.literal(""), z.enum(DEDUCTIBLE_TIMINGS)]),
    upgrades: z.string().refine((v) => parseMoneyToCents(v) !== undefined, "Enter an amount like 500 or 1,250.00"),
    notes: z.string().trim().max(4000, "Notes are too long"),
    exclusions: z.string().trim().max(4000, "Exclusions are too long"),
    estimatedStart: date,
    estimatedCompletion: date,
    scope: z.array(scopeAnswerSchema).max(200),
  })
  .superRefine((v, ctx) => {
    if (!v.owner2Name && (v.owner2Phone || v.owner2Email)) {
      ctx.addIssue({ code: "custom", path: ["owner2Name"], message: "Add the second owner's name" });
    }
    if (v.estimatedStart && v.estimatedCompletion && v.estimatedCompletion < v.estimatedStart) {
      ctx.addIssue({ code: "custom", path: ["estimatedCompletion"], message: "Completion can't be before the start" });
    }
  });
export type ContractDetailsInput = z.infer<typeof contractDetailsSchema>;
export type ScopeAnswerInput = z.infer<typeof scopeAnswerSchema>;
