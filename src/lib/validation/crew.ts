import { z } from "zod";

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
