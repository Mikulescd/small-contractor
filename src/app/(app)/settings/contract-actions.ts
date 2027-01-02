"use server";

import { z } from "zod";

import { inspectPdf, sha256Hex } from "@/lib/agreements/stamp";
import { requireMembership } from "@/lib/auth/session";
import { contractFieldsSchema, isScopeKey, type ContractField } from "@/lib/contracts/fields";
import { APPLIES_TO, CONTRACT_BUCKET, type AppliesTo } from "@/lib/contracts/files";
import { getContractTemplate, listContractTemplates } from "@/lib/contracts/templates";
import { revalidateApp } from "@/lib/revalidate";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { templateNameSchema } from "@/lib/validation/agreements";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change sales settings." };
const GONE = { error: "That contract no longer exists." };
const USED = { error: "Documents were made from this contract, so its PDF can't change. Upload the new PDF as a new contract." };
const isId = (value: unknown) => z.uuid().safeParse(value).success;

async function salesManager() {
  const me = await requireMembership();
  return (await hasPermission(me.membership, "manage_sales")) ? me : null;
}

/** The file name without ".pdf", tidied, as a starting name. */
function nameFrom(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Customer contract").slice(0, 80);
}

/**
 * Adds a contract template from a PDF the browser already uploaded to {company}/templates/{new id}.pdf.
 * It goes last in the list and is used for all jobs until that's changed.
 */
export async function createContractTemplate(path: string, fileName: string): Promise<{ error: string } | { id: string }> {
  const me = await salesManager();
  if (!me || typeof path !== "string" || typeof fileName !== "string") return NOT_ALLOWED;
  const { companyId } = me.membership;
  if (!new RegExp(`^${companyId}/templates/[0-9a-f-]{36}\\.pdf$`).test(path)) return NOT_ALLOWED;
  const supabase = await createClient();
  const bucket = supabase.storage.from(CONTRACT_BUCKET);
  const fail = async (message: string) => {
    await bucket.remove([path]);
    return { error: message };
  };

  const { data: file, error: downloadError } = await bucket.download(path);
  if (downloadError || !file) return fail("The upload didn't finish. Please try again.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = await inspectPdf(bytes);
  if ("error" in checked) return fail(checked.error);

  const current = await listContractTemplates(companyId);
  const { data, error } = await supabase
    .from("contract_templates")
    .insert({
      company_id: companyId,
      name: nameFrom(fileName),
      position: (current.at(-1)?.position ?? -1) + 1,
      storage_path: path,
      file_sha256: sha256Hex(bytes),
      pages: checked.pages,
      created_by: me.id,
    })
    .select("id")
    .single();
  if (error) return fail("Couldn't save the contract. Please try again.");
  revalidateApp();
  return { id: data.id };
}

export async function saveContractFields(templateId: string, fields: ContractField[]): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  const parsed = contractFieldsSchema.safeParse(fields);
  if (!parsed.success) return { error: "A box is off the page or set up wrong. Check the boxes and try again." };
  const { companyId } = me.membership;
  const template = await getContractTemplate(companyId, templateId);
  if (!template) return GONE;
  // Used contracts can still change their boxes (0037): documents already made keep their own copy.
  if (parsed.data.some((f) => f.page >= template.pages.length)) return { error: "A box is on a page this PDF doesn't have." };

  const supabase = await createClient();
  // Scope boxes must be for this company's scope items.
  const itemIds = [...new Set(parsed.data.filter((f) => isScopeKey(f.key)).map((f) => f.itemId!))];
  if (itemIds.length) {
    const { data: items } = await supabase.from("scope_items").select("id").eq("company_id", companyId).in("id", itemIds);
    if ((items?.length ?? 0) !== itemIds.length) return { error: "A box is for a scope item that was removed. Delete it and try again." };
  }
  const { error } = await supabase.from("contract_templates").update({ fields: parsed.data }).eq("company_id", companyId).eq("id", templateId);
  if (error) return error.code === "CT410" ? USED : { error: "Couldn't save. Please try again." };
  revalidateApp();
}

export async function saveContractTemplate(templateId: string, input: { name: string; appliesTo: AppliesTo }): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  const name = templateNameSchema.safeParse(input?.name);
  if (!name.success) return { error: name.error.issues[0]?.message ?? "Check the name." };
  if (!(APPLIES_TO as readonly string[]).includes(input.appliesTo)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_templates")
    .update({ name: name.data, applies_to: input.appliesTo })
    .eq("company_id", me.membership.companyId)
    .eq("id", templateId)
    .is("retired_at", null)
    .select("id");
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Moves a template up or down the list; documents are made in this order. */
export async function moveContractTemplate(templateId: string, direction: "up" | "down"): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId) || (direction !== "up" && direction !== "down")) return NOT_ALLOWED;
  const { companyId } = me.membership;
  const list = await listContractTemplates(companyId);
  const from = list.findIndex((t) => t.id === templateId);
  if (from < 0) return GONE;
  const to = direction === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= list.length) return;
  const order = [...list];
  [order[from], order[to]] = [order[to]!, order[from]!];
  const supabase = await createClient();
  const results = await Promise.all(
    order.map((t, position) =>
      t.position === position ? null : supabase.from("contract_templates").update({ position }).eq("company_id", companyId).eq("id", t.id),
    ),
  );
  if (results.some((r) => r?.error)) return { error: "Couldn't move it. Please try again." };
  revalidateApp();
}

/** Stops using a template: deleted with its PDF if never used, otherwise retired and kept. */
export async function removeContractTemplate(templateId: string): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  const { companyId } = me.membership;
  const template = await getContractTemplate(companyId, templateId);
  if (!template) return GONE;
  const supabase = await createClient();
  const table = supabase.from("contract_templates");
  const { error } = template.used
    ? await table.update({ retired_at: new Date().toISOString() }).eq("company_id", companyId).eq("id", templateId)
    : await table.delete().eq("company_id", companyId).eq("id", templateId);
  if (error) return { error: "Couldn't remove it. Please try again." };
  if (!template.used) await supabase.storage.from(CONTRACT_BUCKET).remove([template.storagePath]);
  revalidateApp();
}

/** How many business days customers have to cancel, and whether Saturdays count as business days. */
export async function saveCancelPeriod(days: number, saturdaysCount: boolean): Promise<Result> {
  const me = await salesManager();
  if (!me || !z.number().int().min(0).max(30).safeParse(days).success || typeof saturdaysCount !== "boolean") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase
    .from("sales_settings")
    .upsert({ company_id: me.membership.companyId, cancel_days: days, cancel_skip_saturday: !saturdaysCount });
  if (error) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

const holidaySchema = z.object({
  day: z.iso.date("Choose the date"),
  name: z.string().trim().min(1, "Enter a name").max(60, "Keep the name under 60 characters"),
});

export async function addHoliday(input: { day: string; name: string }): Promise<Result> {
  const me = await salesManager();
  if (!me) return NOT_ALLOWED;
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the holiday." };
  const supabase = await createClient();
  const { error } = await supabase.from("company_holidays").insert({ company_id: me.membership.companyId, ...parsed.data });
  if (error) return error.code === "23505" ? { error: "That date is already a holiday." } : { error: "Couldn't save. Please try again." };
  revalidateApp();
}

export async function removeHoliday(id: string): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(id)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("company_holidays").delete().eq("company_id", me.membership.companyId).eq("id", id);
  if (error) return { error: "Couldn't remove it. Please try again." };
  revalidateApp();
}
