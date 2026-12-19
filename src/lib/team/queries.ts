import "server-only";

import type { UserRole } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";

export type TeamMember = {
  id: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: UserRole;
};

export type PendingInvite = {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: string;
  expired: boolean;
};

const ROLE_ORDER: Record<UserRole, number> = { owner: 0, admin: 1, office: 2, sales: 3, crew: 4 };

export async function listTeam(companyId: string): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, user_id, full_name, email, phone, role")
    .eq("company_id", companyId)
    .order("created_at");
  if (error) throw new Error(`Could not load team: ${error.message}`);
  return data
    .map((m) => ({ id: m.id, userId: m.user_id, fullName: m.full_name, email: m.email, phone: m.phone, role: m.role }))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}

/** Open invitations (owners/admins only; RLS returns nothing to anyone else). */
export async function listInvites(companyId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .select("id, email, role, expires_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load invites: ${error.message}`);
  const now = Date.now();
  return data.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at).getTime() < now,
  }));
}
