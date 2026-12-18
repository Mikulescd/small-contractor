"use server";

import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { rolePermissionSchema, type RolePermissionInput } from "@/lib/validation/settings";

/** Owners only (RLS enforces it too). */
export async function setRolePermission(input: RolePermissionInput): Promise<{ error: string } | undefined> {
  const { membership } = await requireMembership();
  const parsed = rolePermissionSchema.safeParse(input);
  if (!parsed.success || membership.role !== "owner") return { error: "Only owners can change permissions." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .update({ allowed: parsed.data.allowed })
    .eq("company_id", membership.companyId)
    .eq("role", parsed.data.role)
    .eq("permission", parsed.data.permission)
    .select("role");
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}
