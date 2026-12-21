"use server";

import { z } from "zod";

import { fieldsSchema, type TemplateField } from "@/lib/agreements/fields";
import { AGREEMENT_BUCKET, getContractorTemplate } from "@/lib/agreements/queries";
import { inspectPdf, sha256Hex } from "@/lib/agreements/stamp";
import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { templateNameSchema } from "@/lib/validation/agreements";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change sales settings." };
const USED = { error: "Agreements were sent with this template, so its boxes can't change. Upload the PDF again to start a new one." };
const isId = (value: unknown) => z.uuid().safeParse(value).success;

async function salesManager() {
  const me = await requireMembership();
  return (await hasPermission(me.membership, "manage_sales")) ? me : null;
}

/**
 * Makes the uploaded PDF the company's Independent Contractor Agreement template. The browser has
 * already uploaded it to {company}/templates/{new id}.pdf. The template it replaces is deleted if it
 * was never used, or retired (kept, with the agreements made from it) if it was.
 */
export async function createTemplate(path: string): Promise<{ error: string } | { id: string }> {
  const me = await salesManager();
  if (!me || typeof path !== "string") return NOT_ALLOWED;
  const { companyId } = me.membership;
  if (!new RegExp(`^${companyId}/templates/[0-9a-f-]{36}\\.pdf$`).test(path)) return NOT_ALLOWED;
  const supabase = await createClient();
  const bucket = supabase.storage.from(AGREEMENT_BUCKET);
  const fail = async (message: string) => {
    await bucket.remove([path]);
    return { error: message };
  };

  const { data: file, error: downloadError } = await bucket.download(path);
  if (downloadError || !file) return fail("The upload didn't finish. Please try again.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = await inspectPdf(bytes);
  if ("error" in checked) return fail(checked.error);

  const current = await getContractorTemplate(companyId);
  if (current) {
    const { error } = current.used
      ? await supabase.from("agreement_templates").update({ retired_at: new Date().toISOString() }).eq("id", current.id)
      : await supabase.from("agreement_templates").delete().eq("id", current.id);
    if (error) return fail("Couldn't replace the old template. Please try again.");
    if (!current.used) await bucket.remove([current.storagePath]);
  }

  const { data, error } = await supabase
    .from("agreement_templates")
    .insert({
      company_id: companyId,
      kind: "contractor",
      name: current?.name ?? "Independent Contractor Agreement",
      storage_path: path,
      file_sha256: sha256Hex(bytes),
      pages: checked.pages,
      created_by: me.id,
    })
    .select("id")
    .single();
  if (error) return fail("Couldn't save the template. Please try again.");
  revalidateApp();
  return { id: data.id };
}

export async function saveTemplateFields(templateId: string, fields: TemplateField[]): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  const parsed = fieldsSchema.safeParse(fields);
  if (!parsed.success) return { error: "A box is off the page or set up wrong. Check the boxes and try again." };
  const supabase = await createClient();
  const { data: template } = await supabase
    .from("agreement_templates")
    .select("pages")
    .eq("company_id", me.membership.companyId)
    .eq("id", templateId)
    .maybeSingle();
  if (!template) return { error: "That template no longer exists." };
  const pageCount = (template.pages as unknown[]).length;
  if (parsed.data.some((f) => f.page >= pageCount)) return { error: "A box is on a page this PDF doesn't have." };

  const { error } = await supabase
    .from("agreement_templates")
    .update({ fields: parsed.data })
    .eq("company_id", me.membership.companyId)
    .eq("id", templateId);
  if (error) return error.code === "AG410" ? USED : { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** The agreement's name in the app. Agreements already sent keep the name they had. */
export async function renameTemplate(templateId: string, name: string): Promise<Result> {
  const me = await salesManager();
  const parsed = templateNameSchema.safeParse(name);
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agreement_templates")
    .update({ name: parsed.data })
    .eq("company_id", me.membership.companyId)
    .eq("id", templateId)
    .select("id");
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Stops using the template: deleted if never used, otherwise retired and kept. */
export async function removeTemplate(templateId: string): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(templateId)) return NOT_ALLOWED;
  const current = await getContractorTemplate(me.membership.companyId);
  if (!current || current.id !== templateId) return { error: "That template no longer exists." };
  const supabase = await createClient();
  const { error } = current.used
    ? await supabase.from("agreement_templates").update({ retired_at: new Date().toISOString() }).eq("id", current.id)
    : await supabase.from("agreement_templates").delete().eq("id", current.id);
  if (error) return { error: "Couldn't remove it. Please try again." };
  if (!current.used) await supabase.storage.from(AGREEMENT_BUCKET).remove([current.storagePath]);
  revalidateApp();
}

/** How long a signing link sent by text or email works, 1 to 7 days. */
export async function setLinkDays(days: number): Promise<Result> {
  const me = await salesManager();
  if (!me || !z.number().int().min(1).max(7).safeParse(days).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("sales_settings").upsert({ company_id: me.membership.companyId, link_days: days });
  if (error) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}
