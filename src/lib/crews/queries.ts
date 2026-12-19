import "server-only";

import { isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import type { CurrentMembership } from "@/lib/auth/session";
import { crewPeople, type Crew, type CrewWorker } from "@/lib/crews/people";
import { listMembers } from "@/lib/jobs/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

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
  const [crews, members, workers] = await Promise.all([
    supabase
      .from("crews")
      .select("id, name, leader_user_id, leader_worker_id, archived_at")
      .eq("company_id", companyId)
      .order("name"),
    supabase.from("crew_members").select("crew_id, user_id").eq("company_id", companyId),
    supabase.from("crew_worker_members").select("crew_id, worker_id").eq("company_id", companyId),
  ]);
  const error = crews.error ?? members.error ?? workers.error;
  if (error) throw new Error(`Could not load crews: ${error.message}`);
  return (crews.data ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name,
      retired: c.archived_at !== null,
      memberKeys: [
        ...(members.data ?? []).filter((m) => m.crew_id === c.id).map((m) => `user:${m.user_id}` as const),
        ...(workers.data ?? []).filter((w) => w.crew_id === c.id).map((w) => `worker:${w.worker_id}` as const),
      ],
      leaderKey: c.leader_user_id
        ? (`user:${c.leader_user_id}` as const)
        : c.leader_worker_id
          ? (`worker:${c.leader_worker_id}` as const)
          : null,
    }))
    .sort((a, b) => Number(a.retired) - Number(b.retired));
}

/** People who can be on crews but don't log in. */
export async function listCrewWorkers(companyId: string): Promise<CrewWorker[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("crew_workers")
    .select("id, name, phone, email")
    .eq("company_id", companyId)
    .order("name");
  if (error) throw new Error(`Could not load crew people: ${error.message}`);
  return data;
}

/** Everyone who can be on a crew, for names and pickers. */
export async function listCrewPeople(companyId: string) {
  const [members, workers] = await Promise.all([listMembers(), listCrewWorkers(companyId)]);
  return {
    workers,
    people: crewPeople(
      members.map((m) => ({ userId: m.userId, name: m.name, roleLabel: ROLE_LABELS[m.role], phone: m.phone })),
      workers,
    ),
  };
}
