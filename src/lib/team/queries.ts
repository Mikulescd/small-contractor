import "server-only";

import type { UserRole } from "@/lib/auth/types";
import { findTeammateWith } from "@/lib/crews/people";
import { createClient } from "@/lib/supabase/server";

export type TeamMember = {
  id: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: UserRole;
  /** Printed when they sign for the company. Owners and admins set it. */
  jobTitle: string | null;
};

export type PendingInvite = {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: string;
  expired: boolean;
  /** Whose no-login crew entry this replaces. `matches` > 1 means it's unclear, so nobody's. */
  replaces: { workerId: string; name: string; matches: number } | null;
};

const ROLE_ORDER: Record<UserRole, number> = { owner: 0, admin: 1, office: 2, sales: 3, crew: 4 };

export async function listTeam(companyId: string): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, user_id, full_name, email, phone, role, job_title")
    .eq("company_id", companyId)
    .order("created_at");
  if (error) throw new Error(`Could not load team: ${error.message}`);
  return data
    .map((m) => ({
      id: m.id,
      userId: m.user_id,
      fullName: m.full_name,
      email: m.email,
      phone: m.phone,
      role: m.role,
      jobTitle: m.job_title,
    }))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}

/** Why this phone or email can't be used: a teammate has it. Null when it's free. */
export async function teammateConflict(
  companyId: string,
  contact: { phone: string; email: string },
  exceptMembershipId?: string,
): Promise<{ error: string; field: "phone" | "email" } | null> {
  const team = await listTeam(companyId);
  const taken = findTeammateWith(
    team.filter((m) => m.id !== exceptMembershipId),
    contact,
  );
  if (!taken) return null;
  const who = taken.member.fullName || taken.member.email || "someone";
  const what = taken.field === "phone" ? "phone number" : "email";
  return { field: taken.field, error: `This ${what} belongs to ${who}, who is already on your team.` };
}

/** Open invitations (owners/admins only; RLS returns nothing to anyone else). */
export async function listInvites(companyId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const [{ data, error }, replaced] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, email, role, expires_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
    supabase.rpc("invite_crew_workers", { p_company_id: companyId }),
  ]);
  if (error) throw new Error(`Could not load invites: ${error.message}`);
  if (replaced.error) throw new Error(`Could not load invites: ${replaced.error.message}`);
  const now = Date.now();
  const byInvite = new Map(
    replaced.data.map((r) => [r.invitation_id, { workerId: r.crew_worker_id, name: r.worker_name, matches: r.matches }]),
  );
  return data.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at).getTime() < now,
    replaces: byInvite.get(i.id) ?? null,
  }));
}
