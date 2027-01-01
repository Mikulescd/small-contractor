import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import { phone } from "@/lib/validation/contact";

const role = z.enum(ROLES as [UserRole, ...UserRole[]], { error: "Pick a role" });

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254, "Email is too long")),
  phone,
  role,
  /** Sales reps only, picked by an owner. Blank = choose later. */
  tierId: z.union([z.uuid(), z.literal("")]).optional(),
});
export type InviteInput = z.infer<typeof inviteSchema>;

export const changeRoleSchema = z.object({
  membershipId: z.uuid(),
  role,
});
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;

/** Blank removes the number. */
export const memberPhoneSchema = z.object({ phone });
export type MemberPhoneInput = z.infer<typeof memberPhoneSchema>;

/** Blank removes the title. */
export const memberJobTitleSchema = z.object({
  jobTitle: z.string().trim().max(100, "Job title is too long"),
});
export type MemberJobTitleInput = z.infer<typeof memberJobTitleSchema>;
