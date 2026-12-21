import "server-only";

import type { CurrentMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type SalesTier = { id: string; name: string; rateBp: number; used: boolean; retired: boolean };

/** Every tier, highest rate last. Only for people who manage sales settings; RLS gives others nothing. */
export async function listSalesTiers(companyId: string): Promise<SalesTier[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_tiers")
    .select("id, name, rate_bp, used_at, retired_at")
    .eq("company_id", companyId)
    .order("rate_bp")
    .order("name");
  if (error) throw new Error(`Could not load sales tiers: ${error.message}`);
  return data.map((t) => ({
    id: t.id,
    name: t.name,
    rateBp: t.rate_bp,
    used: t.used_at !== null,
    retired: t.retired_at !== null,
  }));
}

/** Each sales rep's tier, by user id (for people who manage sales settings). */
export async function repTiers(companyId: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_rep_tiers").select("user_id, tier_id").eq("company_id", companyId);
  if (error) throw new Error(`Could not load the reps' tiers: ${error.message}`);
  return Object.fromEntries(data.map((r) => [r.user_id, r.tier_id]));
}

/** The tier picked on each open invite, by invitation id (for people who manage sales settings). */
export async function inviteTiers(companyId: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitation_sales_tiers")
    .select("invitation_id, tier_id")
    .eq("company_id", companyId);
  if (error) throw new Error(`Could not load the invites' tiers: ${error.message}`);
  return Object.fromEntries(data.map((r) => [r.invitation_id, r.tier_id]));
}

/** Whether reps can see their own tier and rate. On unless an owner turned it off. */
export async function repsSeeTier(companyId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_settings")
    .select("reps_see_tier")
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw new Error(`Could not load sales settings: ${error.message}`);
  return data?.reps_see_tier ?? true;
}

/** My own tier. Null if I'm not a sales rep, have none yet, or the company hides them (RLS). */
export async function myTier(me: CurrentMembership, userId: string): Promise<{ name: string; rateBp: number } | null> {
  if (me.role !== "sales") return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_rep_tiers")
    .select("sales_tiers(name, rate_bp)")
    .eq("company_id", me.companyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load your tier: ${error.message}`);
  const tier = data?.sales_tiers;
  return tier ? { name: tier.name, rateBp: tier.rate_bp } : null;
}
