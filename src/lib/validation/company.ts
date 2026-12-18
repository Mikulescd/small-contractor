import { z } from "zod";

import { email, phone } from "@/lib/validation/contact";

export const companyProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter your company name").max(120, "Company name is too long"),
  phone,
  email: email.refine((v) => v.length <= 254, "Email is too long"),
});
export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;
