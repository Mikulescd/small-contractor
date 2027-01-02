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

/** One of an owner's signature or initials boxes, signed on its own. */
export const contractMarkSchema = z.object({
  field: z.string().min(1).max(100),
  image: png(300_000, "Sign every box first"),
  placedAt: z.iso.datetime({ offset: true }),
});
export type ContractMark = z.infer<typeof contractMarkSchema>;

/**
 * An owner (the customer) signs each box separately. The signature is the first signature box's
 * picture, or one signed on its own when the contract has no box for them.
 */
export const ownerSignSchema = contractSignSchema
  .extend({ marks: z.array(contractMarkSchema).max(200, "That's too many boxes") })
  .refine((v) => v.marks.reduce((n, m) => n + m.image.length, 0) <= 3_500_000, {
    message: "The signatures are too large. Clear a few and sign again with smaller strokes.",
  });
export type OwnerSignInput = z.infer<typeof ownerSignSchema>;

/** Exactly one picture for each of the signer's own signature and initials boxes. */
export function marksCoverBoxes(
  fields: readonly { id: string; key: string }[],
  signer: string,
  marks: readonly { field: string }[],
): boolean {
  const boxes = fields.filter((f) => f.key === `${signer}_signature` || f.key === `${signer}_initials`).map((f) => f.id);
  const given = marks.map((m) => m.field);
  return given.length === boxes.length && new Set(given).size === given.length && given.every((id) => boxes.includes(id));
}
