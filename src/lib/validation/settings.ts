import { z } from "zod";

import { SWITCHABLE_PERMISSIONS, SWITCHABLE_ROLES } from "@/lib/auth/permissions";

export const rolePermissionSchema = z.object({
  role: z.enum(SWITCHABLE_ROLES),
  permission: z.enum(SWITCHABLE_PERMISSIONS),
  allowed: z.boolean(),
});
export type RolePermissionInput = z.infer<typeof rolePermissionSchema>;
