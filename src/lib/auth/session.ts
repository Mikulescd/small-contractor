import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type UserRole = Database["public"]["Enums"]["user_role"];

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string | null;
};

export type CurrentMembership = {
  companyId: string;
  companyName: string;
  role: UserRole;
  fullName: string | null;
};

/** The signed-in user, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;

  const claims = data.claims;
  const fullName = claims.user_metadata?.full_name;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: typeof fullName === "string" ? fullName : null,
  };
});

/**
 * The user's company membership, or null if they haven't created/joined one.
 * A user in several companies gets their oldest membership for now
 * (a company switcher can come later).
 */
export const getCurrentMembership = cache(async (): Promise<CurrentMembership | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("company_id, role, full_name, companies(name)")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Could not load membership: ${error.message}`);
  if (!data || !data.companies) return null;

  return {
    companyId: data.company_id,
    companyName: data.companies.name,
    role: data.role,
    fullName: data.full_name,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For pages inside the app: signed in AND belongs to a company. */
export async function requireMembership(): Promise<CurrentUser & { membership: CurrentMembership }> {
  const user = await requireUser();
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  return { ...user, membership };
}
