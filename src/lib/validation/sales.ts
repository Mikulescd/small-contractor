import { z } from "zod";

import { parseRate } from "@/lib/sales/rates";

export const salesTierSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(60, "Keep the name under 60 characters"),
  /** A percentage as typed; the server turns it into basis points. */
  rate: z.string().refine((v) => parseRate(v) !== null, "Enter a rate from 0.01 to 100, like 10 or 12.5"),
});
export type SalesTierInput = z.infer<typeof salesTierSchema>;
