import type { UserRole } from "@/lib/auth/types";

/** Permissions an owner can switch per role. Keep in step with the role_permissions check (migration 0011). */
export const SWITCHABLE_PERMISSIONS = ["view_all_jobs", "view_training", "send_password_reset"] as const;
export type SwitchablePermission = (typeof SWITCHABLE_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<SwitchablePermission, string> = {
  view_all_jobs: "See all jobs and contacts, not just their own",
  view_training: "See the training link",
  send_password_reset: "Send password resets to teammates",
};

/** Roles that have switches. Owners always have every permission. */
export const SWITCHABLE_ROLES = ["admin", "sales", "office", "crew"] as const satisfies readonly UserRole[];
export type SwitchableRole = (typeof SWITCHABLE_ROLES)[number];

/** Admins always see every job and crew only assigned ones, so "view_all_jobs" is for sales and office. */
export function hasSwitch(role: SwitchableRole, permission: SwitchablePermission): boolean {
  return permission !== "view_all_jobs" || role === "sales" || role === "office";
}

type FixedPermission = { label: string; allowed: boolean };

/**
 * What each role can always / never do, for display in Settings. These rules are enforced by the
 * database's RLS policies and the server actions; changing this list changes nothing but the page.
 */
export function fixedPermissions(role: UserRole): FixedPermission[] {
  const owner = role === "owner";
  const admin = owner || role === "admin";
  const staff = role !== "crew";
  // Owners get this line from the switch list; sales and office have the switch itself.
  const seesJobs: FixedPermission[] =
    role === "admin"
      ? [{ label: "See all jobs and contacts", allowed: true }]
      : role === "crew"
        ? [{ label: "See jobs assigned to them or their crew, with the contact and address", allowed: true }]
        : [];
  return [
    ...seesJobs,
    { label: staff ? "Move any job they can see to another stage" : "Move their assigned jobs to another stage", allowed: true },
    {
      label: staff
        ? "Add notes, photos and documents to any job they can see"
        : "Add notes, photos and documents to their assigned jobs",
      allowed: true,
    },
    { label: staff ? "Delete any photo or document on those jobs" : "Delete photos and documents they uploaded", allowed: true },
    { label: "Create, edit and delete contacts", allowed: staff },
    { label: "Create, edit, assign and delete jobs", allowed: staff },
    {
      label: role === "office" ? "Set up crews (only while they can see all jobs)" : "Set up crews",
      allowed: admin || role === "office",
    },
    {
      label: `Invite, remove and change roles of team members${role === "admin" ? " (except owners)" : ""}`,
      allowed: admin,
    },
    { label: "Change the company profile, crew reminders and training link", allowed: admin },
    { label: "Change these permissions and third-party credentials", allowed: owner },
  ];
}
