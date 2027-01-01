import { z } from "zod";

const png = (max: number, empty: string) =>
  z
    .string()
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, empty)
    .max(max, "That drawing is too large. Clear it and try again.");

/** A customer contract signature: the name, signature, initials (when the contract has boxes for them) and consent. */
export const contractSignSchema = z.object({
  name: z.string().trim().min(1, "Type the name").max(120, "Keep the name under 120 characters"),
  signature: png(300_000, "Sign in the signature box first"),
  initials: png(150_000, "Add initials in the initials box first").optional(),
  consent: z.literal(true, "Check the box to agree to sign electronically"),
});
export type ContractSignInput = z.infer<typeof contractSignSchema>;
