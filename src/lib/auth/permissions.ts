import type { UserRole } from "@/lib/auth/types";

/** Permissions an owner can switch per role. Keep in step with the role_permissions check (migration 0010). */
export const SWITCHABLE_PERMISSIONS = ["send_password_reset"] as const;
export type SwitchablePermission = (typeof SWITCHABLE_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<SwitchablePermission, string> = {
  send_password_reset: "Send password resets to teammates",
};

/** Roles that have switches. Owners always have every permission. */
export const SWITCHABLE_ROLES = ["admin", "sales", "office", "crew"] as const satisfies readonly UserRole[];
export type SwitchableRole = (typeof SWITCHABLE_ROLES)[number];

type FixedPermission = { label: string; allowed: boolean };

/**
 * What each role can always / never do, for display in Settings. These rules are enforced by the
 * database's RLS policies and the server actions; changing this list changes nothing but the page.
 */
export function fixedPermissions(role: UserRole): FixedPermission[] {
  const owner = role === "owner";
  const admin = owner || role === "admin";
  const staff = role !== "crew";
  return [
    {
      label: staff ? "See all jobs and contacts" : "See jobs assigned to them, with the contact and address",
      allowed: true,
    },
    { label: staff ? "Move any job to another stage" : "Move their assigned jobs to another stage", allowed: true },
    {
      label: staff
        ? "Add notes, photos and documents to any job"
        : "Add notes, photos and documents to their assigned jobs",
      allowed: true,
    },
    { label: staff ? "Delete any photo or document" : "Delete photos and documents they uploaded", allowed: true },
    { label: "Create, edit and delete contacts", allowed: staff },
    { label: "Create, edit, assign and delete jobs", allowed: staff },
    {
      label: `Invite, remove and change roles of team members${role === "admin" ? " (except owners)" : ""}`,
      allowed: admin,
    },
    { label: "Change these permissions", allowed: owner },
  ];
}
