import type { UserRole } from "@/lib/auth/types";

/** Permissions an owner can switch per role. Keep in step with the role_permissions check (migration 0034). */
export const SWITCHABLE_PERMISSIONS = [
  "view_all_jobs",
  "schedule_jobs",
  "view_training",
  "send_password_reset",
  "manage_sales",
  "manage_credentials",
  "see_job_value",
  "sign_contracts",
] as const;
export type SwitchablePermission = (typeof SWITCHABLE_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<SwitchablePermission, string> = {
  view_all_jobs: "See all jobs and contacts, not just their own",
  schedule_jobs: "Schedule work and inspections",
  view_training: "See the training link",
  send_password_reset: "Send password resets to teammates",
  manage_sales: "Manage sales settings, and each rep's tier and rate",
  manage_credentials: "Change third-party credentials",
  see_job_value: "See jobs' estimated value",
  sign_contracts: "Sign customer contracts for the company",
};

/** Roles that have switches. Owners always have every permission. */
export const SWITCHABLE_ROLES = ["admin", "sales", "office", "crew"] as const satisfies readonly UserRole[];
export type SwitchableRole = (typeof SWITCHABLE_ROLES)[number];

/**
 * Admins always see every job and crew only assigned ones, so "view_all_jobs" is for sales and office.
 * Crew never schedule. Only admins and office can be given sales settings, and only admins credentials.
 * Only crew have a job-value switch; everyone else always sees values.
 */
export function hasSwitch(role: SwitchableRole, permission: SwitchablePermission): boolean {
  if (permission === "view_all_jobs") return role === "sales" || role === "office";
  if (permission === "manage_sales") return role === "admin" || role === "office";
  if (permission === "manage_credentials") return role === "admin";
  if (permission === "see_job_value") return role === "crew";
  if (permission === "sign_contracts") return role === "admin" || role === "office";
  return permission !== "schedule_jobs" || role !== "crew";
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
  // Shown as "can't" for roles that have no switch for it. Owners get these lines from the switch list.
  const neverManages: FixedPermission[] = (["manage_sales", "manage_credentials", "sign_contracts"] as const)
    .filter((p) => role !== "owner" && !hasSwitch(role, p))
    .map((p) => ({ label: PERMISSION_LABELS[p], allowed: false }));
  // Crew have a switch for this; owners get it from the switch list.
  const seesValues: FixedPermission[] = staff && !owner ? [{ label: PERMISSION_LABELS.see_job_value, allowed: true }] : [];
  return [
    ...seesJobs,
    ...seesValues,
    { label: staff ? "Move any job they can see to another stage" : "Move their assigned jobs to another stage", allowed: true },
    {
      label: staff
        ? "Add notes, photos and documents to any job they can see"
        : "Add notes, photos and documents to their assigned jobs",
      allowed: true,
    },
    { label: staff ? "Delete any photo or document on those jobs" : "Delete photos and documents they uploaded", allowed: true },
    { label: staff ? "See the calendar for any job they can see" : "See their own schedule", allowed: true },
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
    { label: "Change the company profile, crew settings and training link", allowed: admin },
    ...neverManages,
    { label: "Change these permissions", allowed: owner },
  ];
}
