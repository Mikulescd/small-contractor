import "server-only";

import type { CurrentMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { fieldsReady, fieldsSchema, type TemplateField } from "./fields";
import type { PageSize } from "./stamp";

export { AGREEMENT_BUCKET } from "./files";

export type AgreementTemplate = {
  id: string;
  name: string;
  pages: PageSize[];
  fields: TemplateField[];
  storagePath: string;
  fileSha256: string;
  used: boolean;
  ready: boolean;
  createdAt: string;
};

export type AgreementStatus = "waiting_rep" | "waiting_owner" | "signed" | "declined" | "cancelled";

export type Agreement = {
  id: string;
  title: string;
  userId: string;
  repName: string | null;
  repEmail: string | null;
  tierId: string | null;
  tierName: string | null;
  rateBp: number | null;
  effectiveDate: string;
  source: "app" | "upload";
  status: AgreementStatus;
  templateId: string | null;
  templateSha256: string | null;
  repSignature: string | null;
  repSignedName: string | null;
  repSignedAt: string | null;
  repIp: string | null;
  repDevice: string | null;
  /** How the rep signed: in the app, or by a text or email link. Null for older ones. */
  repMethod: RepMethod | null;
  ownerSignature: string | null;
  ownerSignedName: string | null;
  ownerTitle: string | null;
  ownerSignedAt: string | null;
  declineReason: string | null;
  filePath: string | null;
  fileSha256: string | null;
  createdAt: string;
};

export type RepMethod = "app" | "text" | "email";

export const OPEN_STATUSES: readonly AgreementStatus[] = ["waiting_rep", "waiting_owner"];

const TEMPLATE_COLUMNS = "id, name, pages, fields, storage_path, file_sha256, used_at, created_at";
const AGREEMENT_COLUMNS =
  "id, title, user_id, rep_name, rep_email, tier_id, tier_name, rate_bp, effective_date, source, status, template_id, template_sha256, " +
  "rep_signature, rep_signed_name, rep_signed_at, rep_ip, rep_device, rep_method, owner_signature, owner_signed_name, owner_title, " +
  "owner_signed_at, decline_reason, file_path, file_sha256, created_at";

type TemplateRow = {
  id: string;
  name: string;
  pages: unknown;
  fields: unknown;
  storage_path: string;
  file_sha256: string;
  used_at: string | null;
  created_at: string;
};

function toTemplate(t: TemplateRow): AgreementTemplate {
  const parsed = fieldsSchema.safeParse(t.fields);
  const fields = parsed.success ? parsed.data : [];
  return {
    id: t.id,
    name: t.name,
    pages: t.pages as PageSize[],
    fields,
    storagePath: t.storage_path,
    fileSha256: t.file_sha256,
    used: t.used_at !== null,
    ready: fieldsReady(fields),
    createdAt: t.created_at,
  };
}

type AgreementRow = {
  id: string;
  title: string;
  user_id: string;
  rep_name: string | null;
  rep_email: string | null;
  tier_id: string | null;
  tier_name: string | null;
  rate_bp: number | null;
  effective_date: string;
  source: string;
  status: string;
  template_id: string | null;
  template_sha256: string | null;
  rep_signature: string | null;
  rep_signed_name: string | null;
  rep_signed_at: string | null;
  rep_ip: string | null;
  rep_device: string | null;
  rep_method: string | null;
  owner_signature: string | null;
  owner_signed_name: string | null;
  owner_title: string | null;
  owner_signed_at: string | null;
  decline_reason: string | null;
  file_path: string | null;
  file_sha256: string | null;
  created_at: string;
};

function toAgreement(a: AgreementRow): Agreement {
  return {
    id: a.id,
    title: a.title,
    userId: a.user_id,
    repName: a.rep_name,
    repEmail: a.rep_email,
    tierId: a.tier_id,
    tierName: a.tier_name,
    rateBp: a.rate_bp,
    effectiveDate: a.effective_date,
    source: a.source as Agreement["source"],
    status: a.status as AgreementStatus,
    templateId: a.template_id,
    templateSha256: a.template_sha256,
    repSignature: a.rep_signature,
    repSignedName: a.rep_signed_name,
    repSignedAt: a.rep_signed_at,
    repIp: a.rep_ip,
    repDevice: a.rep_device,
    repMethod: a.rep_method as RepMethod | null,
    ownerSignature: a.owner_signature,
    ownerSignedName: a.owner_signed_name,
    ownerTitle: a.owner_title,
    ownerSignedAt: a.owner_signed_at,
    declineReason: a.decline_reason,
    filePath: a.file_path,
    fileSha256: a.file_sha256,
    createdAt: a.created_at,
  };
}

/** The company's current Independent Contractor Agreement template (not retired), if any. */
export async function getContractorTemplate(companyId: string): Promise<AgreementTemplate | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agreement_templates")
    .select(TEMPLATE_COLUMNS)
    .eq("company_id", companyId)
    .eq("kind", "contractor")
    .is("retired_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not load the agreement template: ${error.message}`);
  return data ? toTemplate(data) : null;
}

/** Any template of this company, retired or not (an agreement keeps the one it was made from). */
export async function getTemplate(companyId: string, templateId: string): Promise<AgreementTemplate | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("agreement_templates")
    .select(TEMPLATE_COLUMNS)
    .eq("company_id", companyId)
    .eq("id", templateId)
    .maybeSingle();
  return data ? toTemplate(data) : null;
}

/** When the company's first template was added; reps who joined before then aren't asked to sign. */
async function firstTemplateAt(companyId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("agreement_templates")
    .select("created_at")
    .eq("company_id", companyId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return data?.created_at ?? null;
}

/** How many days a signing link works (1–7). */
export async function getLinkDays(companyId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sales_settings").select("link_days").eq("company_id", companyId).maybeSingle();
  if (error) throw new Error(`Could not load sales settings: ${error.message}`);
  return data?.link_days ?? 7;
}

/** Every agreement in the company, newest first (for people who manage sales; RLS gives others their own). */
export async function listAgreements(companyId: string): Promise<Agreement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agreements")
    .select(AGREEMENT_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load agreements: ${error.message}`);
  return (data as unknown as AgreementRow[]).map(toAgreement);
}

export async function getAgreement(companyId: string, id: string): Promise<Agreement | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("agreements")
    .select(AGREEMENT_COLUMNS)
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle();
  return data ? toAgreement(data as unknown as AgreementRow) : null;
}

/** A sales rep's view of their own agreement, for the reminder and the More page. */
export type MyAgreement =
  | { state: "sign"; id: string; title: string }
  | { state: "waiting_owner" | "signed"; id: string; title: string }
  | { state: "preparing" }
  | null;

export async function myAgreement(me: CurrentMembership, userId: string): Promise<MyAgreement> {
  if (me.role !== "sales") return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("agreements")
    .select("id, title, status")
    .eq("company_id", me.companyId)
    .eq("user_id", userId)
    .in("status", ["waiting_rep", "waiting_owner", "signed"])
    .order("created_at", { ascending: false });
  const open = data?.find((a) => a.status !== "signed");
  if (open) return { state: open.status === "waiting_rep" ? "sign" : "waiting_owner", id: open.id, title: open.title };
  const signed = data?.[0];
  if (signed) return { state: "signed", id: signed.id, title: signed.title };

  // New reps (joined after the company started using agreements) who don't have one yet.
  const [template, startedAt, mine] = await Promise.all([
    getContractorTemplate(me.companyId),
    firstTemplateAt(me.companyId),
    supabase.from("memberships").select("created_at").eq("company_id", me.companyId).eq("user_id", userId).maybeSingle(),
  ]);
  if (template?.ready && startedAt && mine.data && mine.data.created_at >= startedAt) return { state: "preparing" };
  return null;
}
