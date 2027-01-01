import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { ScopeItem, ScopeSection } from "./items";

/** The company's scope list in order, retired items included (flagged). The whole team can read it. */
export async function listScopeItems(companyId: string): Promise<ScopeItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scope_items")
    .select("id, section, name, choices, number_label, text_label, position, retired_at")
    .eq("company_id", companyId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`Could not load the scope list: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    section: r.section as ScopeSection,
    name: r.name,
    choices: r.choices,
    numberLabel: r.number_label,
    textLabel: r.text_label,
    position: r.position,
    retired: r.retired_at !== null,
  }));
}
