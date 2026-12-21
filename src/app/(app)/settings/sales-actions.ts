"use server";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { parseRate } from "@/lib/sales/rates";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { salesTierSchema, type SalesTierInput } from "@/lib/validation/sales";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change sales settings." };

/** Messages for the database's rules (migration 0025). */
function tierError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "23505":
      return { error: "You already have a tier with that name." };
    case "23503":
      return { error: "An open invite uses this tier. Change or cancel that invite first." };
    case "ST409":
      return { error: "Someone on your team or an open invite has this tier. Move them to another tier first." };
    case "ST410":
      return { error: "This tier has been used, so it can't be deleted. Retire it instead." };
    case "ST422":
      return { error: "Only sales reps have a tier. Refresh the page and try again." };
    case "ST423":
      return { error: "That tier is no longer available. Refresh the page and pick another." };
    default:
      return { error: "Couldn't save. Please try again." };
  }
}

/** Owners, and roles switched on in User permissions (RLS enforces it too). */
async function salesCompany() {
  const { membership } = await requireMembership();
  return (await hasPermission(membership, "manage_sales")) ? membership.companyId : null;
}

const isId = (value: unknown) => z.uuid().safeParse(value).success;

/** Adds a tier, or changes one when `tierId` is given. */
export async function saveSalesTier(input: SalesTierInput, tierId?: string): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || (tierId !== undefined && !isId(tierId))) return NOT_ALLOWED;
  const parsed = salesTierSchema.safeParse(input);
  const rate = parsed.success ? parseRate(parsed.data.rate) : null;
  if (!parsed.success || rate === null) return { error: "Check the name and rate." };

  const supabase = await createClient();
  const values = { name: parsed.data.name, rate_bp: rate };
  const { data, error } = tierId
    ? await supabase.from("sales_tiers").update(values).eq("company_id", companyId).eq("id", tierId).select("id")
    : await supabase.from("sales_tiers").insert({ ...values, company_id: companyId }).select("id");
  if (error) return tierError(error);
  if (!data.length) return { error: "That tier no longer exists." };
  revalidateApp();
}

/** A retired tier isn't offered anymore, but stays on record. */
export async function setTierRetired(tierId: string, retired: boolean): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(tierId) || typeof retired !== "boolean") return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_tiers")
    .update({ retired_at: retired ? new Date().toISOString() : null })
    .eq("company_id", companyId)
    .eq("id", tierId)
    .select("id");
  if (error) return tierError(error);
  if (!data.length) return { error: "That tier no longer exists." };
  revalidateApp();
}

/** Only a tier nobody has ever had. */
export async function deleteSalesTier(tierId: string): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(tierId)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("sales_tiers").delete().eq("company_id", companyId).eq("id", tierId);
  if (error) return tierError(error);
  revalidateApp();
}

export async function setRepsSeeTier(on: boolean): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || typeof on !== "boolean") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("sales_settings").upsert({ company_id: companyId, reps_see_tier: on });
  if (error) return tierError(error);
  revalidateApp();
}

/** Puts a sales rep on a tier. */
export async function setRepTier(userId: string, tierId: string): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(userId) || !isId(tierId)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase
    .from("sales_rep_tiers")
    .upsert({ company_id: companyId, user_id: userId, tier_id: tierId });
  if (error) return tierError(error);
  revalidateApp();
}

/** Picks the tier an invited sales rep starts on. Null = choose later. */
export async function setInviteTier(invitationId: string, tierId: string | null): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(invitationId) || (tierId !== null && !isId(tierId))) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = tierId
    ? await supabase
        .from("invitation_sales_tiers")
        .upsert({ invitation_id: invitationId, company_id: companyId, tier_id: tierId })
    : await supabase
        .from("invitation_sales_tiers")
        .delete()
        .eq("company_id", companyId)
        .eq("invitation_id", invitationId);
  if (error) return tierError(error);
  revalidateApp();
}
