import "server-only";

import type { PageSize } from "@/lib/agreements/stamp";
import { createClient } from "@/lib/supabase/server";

import { contractFieldsReady, contractFieldsSchema, type ContractField } from "./fields";
import type { AppliesTo } from "./files";

export type ContractTemplate = {
  id: string;
  name: string;
  appliesTo: AppliesTo;
  position: number;
  pages: PageSize[];
  fields: ContractField[];
  storagePath: string;
  used: boolean;
  ready: boolean;
};

const COLUMNS = "id, name, applies_to, position, pages, fields, storage_path, used_at";

type Row = {
  id: string;
  name: string;
  applies_to: string;
  position: number;
  pages: unknown;
  fields: unknown;
  storage_path: string;
  used_at: string | null;
};

function toTemplate(r: Row): ContractTemplate {
  const parsed = contractFieldsSchema.safeParse(r.fields);
  const fields = parsed.success ? parsed.data : [];
  return {
    id: r.id,
    name: r.name,
    appliesTo: r.applies_to as AppliesTo,
    position: r.position,
    pages: r.pages as PageSize[],
    fields,
    storagePath: r.storage_path,
    used: r.used_at !== null,
    ready: contractFieldsReady(fields),
  };
}

/** The company's current contract templates, in the order documents are made. */
export async function listContractTemplates(companyId: string): Promise<ContractTemplate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_templates")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .is("retired_at", null)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`Could not load contract templates: ${error.message}`);
  return data.map(toTemplate);
}

/** One template, retired or not; null if it isn't the company's or the user can't see it. */
export async function getContractTemplate(companyId: string, id: string): Promise<ContractTemplate | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("contract_templates").select(COLUMNS).eq("company_id", companyId).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the contract template: ${error.message}`);
  return data ? toTemplate(data) : null;
}

export type CancelSettings = { days: number; skipSaturday: boolean; holidays: { id: string; day: string; name: string }[] };

/** The cancel period and the company's holidays from this year on (this and next year's federal ones filled in first). */
export async function getCancelSettings(companyId: string): Promise<CancelSettings> {
  const supabase = await createClient();
  await supabase.rpc("fill_company_holidays", { p_company_id: companyId });
  const [settings, holidays] = await Promise.all([
    supabase.from("sales_settings").select("cancel_days, cancel_skip_saturday").eq("company_id", companyId).maybeSingle(),
    supabase
      .from("company_holidays")
      .select("id, day, name")
      .eq("company_id", companyId)
      .gte("day", `${new Date().getUTCFullYear()}-01-01`)
      .order("day"),
  ]);
  if (holidays.error) throw new Error(`Could not load holidays: ${holidays.error.message}`);
  return {
    days: settings.data?.cancel_days ?? 3,
    skipSaturday: settings.data?.cancel_skip_saturday ?? true,
    holidays: holidays.data,
  };
}
