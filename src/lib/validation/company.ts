import { z } from "zod";

import { email, phone } from "@/lib/validation/contact";

export const companyProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter your company name").max(120, "Company name is too long"),
  phone,
  email: email.refine((v) => v.length <= 254, "Email is too long"),
  /** For contracts and other documents; the app keeps showing `name`. Blank = use `name`. */
  legalName: z.string().trim().max(200, "Legal name is too long"),
  address: z.string().trim().max(300, "Address is too long"),
  licenseNumber: z.string().trim().max(100, "License number is too long"),
  warrantyUrl: z
    .string()
    .trim()
    .max(500, "Web address is too long")
    .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Enter a web address starting with https://"),
});
export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;
