import "server-only";

import { isAdminRole } from "@/lib/auth/roles";
import type { CurrentMembership } from "@/lib/auth/session";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

export type Crew = {
  id: string;
  name: string;
  leaderUserId: string | null;
  retired: boolean;
  memberIds: string[];
};

/**
 * Owners, admins and office set up crews. Office limited to their own jobs can't, because joining
 * a crew opens all its jobs. Same rule as can_manage_crews() in the database.
 */
export async function canManageCrews(me: CurrentMembership): Promise<boolean> {
  if (isAdminRole(me.role)) return true;
  return me.role === "office" && (await hasPermission(me, "view_all_jobs"));
}

/** Every crew in the company by name, retired ones last. */
export async function listCrews(companyId: string): Promise<Crew[]> {
  const supabase = await createClient();
  const [crews, members] = await Promise.all([
    supabase.from("crews").select("id, name, leader_user_id, archived_at").eq("company_id", companyId).order("name"),
    supabase.from("crew_members").select("crew_id, user_id").eq("company_id", companyId),
  ]);
  const error = crews.error ?? members.error;
  if (error) throw new Error(`Could not load crews: ${error.message}`);
  return (crews.data ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name,
      leaderUserId: c.leader_user_id,
      retired: c.archived_at !== null,
      memberIds: (members.data ?? []).filter((m) => m.crew_id === c.id).map((m) => m.user_id),
    }))
    .sort((a, b) => Number(a.retired) - Number(b.retired));
}
