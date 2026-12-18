import "server-only";

import type { SwitchablePermission } from "@/lib/auth/permissions";
import type { CurrentMembership } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";

/** Whether my role has this switchable permission in my company. */
export async function hasPermission(me: CurrentMembership, permission: SwitchablePermission): Promise<boolean> {
  if (me.role === "owner") return true;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .select("allowed")
    .eq("company_id", me.companyId)
    .eq("role", me.role)
    .eq("permission", permission)
    .maybeSingle();
  if (error) throw new Error(`Could not load permissions: ${error.message}`);
  return data?.allowed ?? false;
}

/** Roles switched on for this permission (for owners/admins; RLS hides other roles' rows from everyone else). */
export async function rolesWithPermission(companyId: string, permission: SwitchablePermission): Promise<UserRole[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .select("role")
    .eq("company_id", companyId)
    .eq("permission", permission)
    .eq("allowed", true);
  if (error) throw new Error(`Could not load permissions: ${error.message}`);
  return data.map((r) => r.role);
}
