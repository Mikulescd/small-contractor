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
