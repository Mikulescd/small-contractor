import { z } from "zod";

import { choicesProblem, parseChoices, SCOPE_SECTIONS } from "@/lib/scope/items";

const label = (what: string) => z.string().trim().max(40, `${what} must be 40 characters or fewer`);

/** A scope item as typed in Sales settings. Choices are one comma-separated line. */
export const scopeItemSchema = z
  .object({
    section: z.enum(SCOPE_SECTIONS),
    name: z.string().trim().min(1, "Enter a name").max(80, "Name must be 80 characters or fewer"),
    choices: z.string().max(500, "Too many choices"),
    numberLabel: label("The number's label"),
    textLabel: label("The text's label"),
  })
  .superRefine((v, ctx) => {
    const problem = choicesProblem(parseChoices(v.choices));
    if (problem) ctx.addIssue({ code: "custom", path: ["choices"], message: problem });
  });
export type ScopeItemInput = z.infer<typeof scopeItemSchema>;
