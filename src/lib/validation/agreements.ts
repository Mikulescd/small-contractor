import { z } from "zod";

export const signSchema = z.object({
  signature: z
    .string()
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Sign in the box first")
    .max(300_000, "That signature is too large. Clear it and sign again."),
  name: z.string().trim().min(1, "Type your name").max(100, "Keep your name under 100 characters"),
  title: z.string().trim().max(100, "Keep the title under 100 characters").optional(),
  consent: z.literal(true, "Check the box to agree to sign electronically"),
});
export type SignInput = z.infer<typeof signSchema>;

export const templateNameSchema = z.string().trim().min(1, "Enter a name").max(80, "Keep the name under 80 characters");
