import type { UserRole } from "@/lib/auth/types";

const STAFF_ROLES: readonly UserRole[] = ["owner", "admin", "sales", "office"];

/** Owner/admin/sales/office can create and edit contacts, jobs, etc. Crew is read-mostly. */
export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}
