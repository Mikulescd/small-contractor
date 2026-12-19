import { z } from "zod";

export const crewNameSchema = z.object({
  name: z.string().trim().min(1, "Enter a crew name").max(60, "Crew name is too long"),
});
export type CrewNameInput = z.infer<typeof crewNameSchema>;
