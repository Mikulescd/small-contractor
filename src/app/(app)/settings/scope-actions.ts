"use server";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { parseChoices, STANDARD_SCOPE } from "@/lib/scope/items";
import { listScopeItems } from "@/lib/scope/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { scopeItemSchema, type ScopeItemInput } from "@/lib/validation/scope";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change sales settings." };
const FAILED = { error: "Couldn't save. Please try again." };

function scopeError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "23505":
      return { error: "You already have a scope item with that name." };
    case "23503":
      return { error: "This item is on a job, so it can't be deleted. Retire it instead." };
    default:
      return FAILED;
  }
}

/** Owners, and roles switched on for sales settings (RLS enforces it too). */
async function salesCompany() {
  const { membership } = await requireMembership();
  return (await hasPermission(membership, "manage_sales")) ? membership.companyId : null;
}

const isId = (value: unknown) => z.uuid().safeParse(value).success;

/** Adds an item at the end of the list, or changes one when `itemId` is given. */
export async function saveScopeItem(input: ScopeItemInput, itemId?: string): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || (itemId !== undefined && !isId(itemId))) return NOT_ALLOWED;
  const parsed = scopeItemSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const row = {
    section: parsed.data.section,
    name: parsed.data.name,
    choices: parseChoices(parsed.data.choices),
    number_label: parsed.data.numberLabel || null,
    text_label: parsed.data.textLabel || null,
  };
  const supabase = await createClient();
  if (itemId) {
    const { data, error } = await supabase
      .from("scope_items")
      .update(row)
      .eq("company_id", companyId)
      .eq("id", itemId)
      .select("id");
    if (error) return scopeError(error);
    if (!data.length) return FAILED;
  } else {
    const items = await listScopeItems(companyId);
    const position = Math.max(0, ...items.map((i) => i.position)) + 1;
    const { error } = await supabase.from("scope_items").insert({ ...row, company_id: companyId, position });
    if (error) return scopeError(error);
  }
  revalidateApp();
}

/** Swaps an item with the one above or below it among the section's current items. */
export async function moveScopeItem(itemId: string, direction: "up" | "down"): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(itemId) || (direction !== "up" && direction !== "down")) return NOT_ALLOWED;
  const items = await listScopeItems(companyId);
  const item = items.find((i) => i.id === itemId);
  if (!item) return FAILED;
  const list = items.filter((i) => i.section === item.section && !i.retired);
  const at = list.indexOf(item);
  const other = list[direction === "up" ? at - 1 : at + 1];
  if (!other) return;

  // Renumber the section so equal positions can't stall a move.
  const order = list.map((i) => i.id);
  order[at] = other.id;
  order[list.indexOf(other)] = item.id;
  const base = Math.min(...list.map((i) => i.position));
  const supabase = await createClient();
  const results = await Promise.all(
    order.map((id, n) => supabase.from("scope_items").update({ position: base + n }).eq("company_id", companyId).eq("id", id)),
  );
  if (results.some((r) => r.error)) return FAILED;
  revalidateApp();
}

/** Retired items stay on the jobs that have them but can't be picked for new ones. */
export async function setScopeItemRetired(itemId: string, retired: boolean): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId || !isId(itemId) || typeof retired !== "boolean") return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scope_items")
    .update({ retired_at: retired ? new Date().toISOString() : null })
    .eq("company_id", companyId)
    .eq("id", itemId)
    .select("id");
  if (error) return scopeError(error);
  if (!data.length) return FAILED;
  revalidateApp();
}

/** Deletes an item no job uses. One that's on a job (the database refuses) is retired instead. */
export async function removeScopeItem(itemId: string): Promise<Result | { retired: true }> {
  const companyId = await salesCompany();
  if (!companyId || !isId(itemId)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scope_items")
    .delete()
    .eq("company_id", companyId)
    .eq("id", itemId)
    .select("id");
  if (error?.code === "23503") {
    const retired = await setScopeItemRetired(itemId, true);
    return retired ?? { retired: true };
  }
  if (error) return scopeError(error);
  if (!data.length) return FAILED;
  revalidateApp();
}

/** Fills an empty list with the standard roofing items, to change from there. */
export async function addStandardScope(): Promise<Result> {
  const companyId = await salesCompany();
  if (!companyId) return NOT_ALLOWED;
  if ((await listScopeItems(companyId)).length > 0) return { error: "Your scope list already has items." };
  const supabase = await createClient();
  const { error } = await supabase.from("scope_items").insert(
    STANDARD_SCOPE.map((s, n) => ({
      company_id: companyId,
      section: s.section,
      name: s.name,
      choices: s.choices ?? [],
      number_label: s.numberLabel ?? null,
      text_label: s.textLabel ?? null,
      position: n + 1,
    })),
  );
  if (error) return scopeError(error);
  revalidateApp();
}
