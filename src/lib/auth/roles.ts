import type { UserRole } from "@/lib/auth/types";

export const ROLES: readonly UserRole[] = ["owner", "admin", "sales", "office", "crew"];

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Owner",
  admin: "Admin",
  sales: "Sales",
  office: "Office",
  crew: "Crew",
};

/** One line on what each role can do, shown when picking a role. */
export const ROLE_HINTS: Record<UserRole, string> = {
  owner: "Everything, including other owners",
  admin: "Everything except owners",
  sales: "Contacts and jobs",
  office: "Contacts and jobs",
  crew: "Only jobs assigned to them or their crew",
};

const STAFF_ROLES: readonly UserRole[] = ["owner", "admin", "sales", "office"];

/** Owner/admin/sales/office can create and edit contacts, jobs, etc. Crew is read-mostly. */
export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

/** Owners and admins manage the team: invites, roles, removing people. */
export function isAdminRole(role: UserRole): boolean {
  return role === "owner" || role === "admin";
}

/** Roles this person may give others. Only owners can make owners (the database enforces it too). */
export function assignableRoles(myRole: UserRole): UserRole[] {
  if (myRole === "owner") return [...ROLES];
  if (myRole === "admin") return ROLES.filter((r) => r !== "owner");
  return [];
}

/** Whether `me` may change or remove a member who currently has `theirRole`. Never yourself. */
export function canManageMember(myRole: UserRole, theirRole: UserRole, isSelf: boolean): boolean {
  if (isSelf || !isAdminRole(myRole)) return false;
  return theirRole !== "owner" || myRole === "owner";
}
