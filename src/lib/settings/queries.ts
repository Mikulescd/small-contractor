import "server-only";

import type { SwitchablePermission } from "@/lib/auth/permissions";
import type { CurrentMembership } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/types";
import type { CrewReminder } from "@/lib/crews/reminders";
import { LOGO_BUCKET } from "@/lib/files/logo";
import { WARRANTY_BUCKET } from "@/lib/files/warranty";
import { createClient } from "@/lib/supabase/server";
import { docusignConfigSchema, type DocusignConfig } from "@/lib/validation/settings";
import { isNoticeKind, type NoticeKind } from "@/lib/notices/kinds";

/** Whether my role has this switchable permission in my company. */
export async function hasPermission(me: CurrentMembership, permission: SwitchablePermission): Promise<boolean> {
  if (me.role === "owner") return true;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .select("allowed")
    .eq("company_id", me.companyId)
    .eq("role", me.role)
    .eq("permission", permission)
    .maybeSingle();
  if (error) throw new Error(`Could not load permissions: ${error.message}`);
  return data?.allowed ?? false;
}

/** Roles switched on for this permission (for owners/admins; RLS hides other roles' rows from everyone else). */
export async function rolesWithPermission(companyId: string, permission: SwitchablePermission): Promise<UserRole[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .select("role")
    .eq("company_id", companyId)
    .eq("permission", permission)
    .eq("allowed", true);
  if (error) throw new Error(`Could not load permissions: ${error.message}`);
  return data.map((r) => r.role);
}

/** The company's training website, or null if unset (or my role isn't allowed to see it). */
export async function getTrainingUrl(companyId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("company_settings")
    .select("training_url")
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  return data?.training_url ?? null;
}

/** Saved DocuSign settings without the private key (only for people who manage credentials, by RLS). */
export async function getDocusignConfig(companyId: string): Promise<DocusignConfig | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("integration_credentials")
    .select("config")
    .eq("company_id", companyId)
    .eq("provider", "docusign")
    .maybeSingle();
  if (error) throw new Error(`Could not load credentials: ${error.message}`);
  return data ? docusignConfigSchema.parse(data.config) : null;
}

/** Name, phone, email, and a link to the logo that works for an hour. */
export async function getCompanyProfile(companyId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .select("name, phone, email, logo_path, legal_name, address, license_number, warranty_url")
    .eq("id", companyId)
    .single();
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  const signed = data.logo_path
    ? await supabase.storage.from(LOGO_BUCKET).createSignedUrl(data.logo_path, 60 * 60)
    : null;
  return {
    name: data.name,
    phone: data.phone,
    email: data.email,
    legalName: data.legal_name,
    address: data.address,
    licenseNumber: data.license_number,
    warrantyUrl: data.warranty_url,
    logoUrl: signed?.data?.signedUrl ?? null,
  };
}

/** Reminder times (earliest first), the time zone they're in, and who can lead a crew. */
/** Which kinds of notices also go to phones, for the company. */
export async function getPushKinds(companyId: string): Promise<NoticeKind[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").select("push_kinds").eq("id", companyId).single();
  if (error) throw new Error(`Could not load phone notice settings: ${error.message}`);
  return data.push_kinds.filter(isNoticeKind);
}

export async function getCrewSettings(
  companyId: string,
): Promise<{ reminders: CrewReminder[]; timeZone: string | null; workerLeadersAllowed: boolean; pushKinds: NoticeKind[] }> {
  const supabase = await createClient();
  const [reminders, company] = await Promise.all([
    supabase
      .from("crew_reminders")
      .select("id, days_before, send_time")
      .eq("company_id", companyId)
      .order("days_before", { ascending: false })
      .order("send_time"),
    supabase.from("companies").select("time_zone, worker_leaders_allowed, push_kinds").eq("id", companyId).single(),
  ]);
  const error = reminders.error ?? company.error;
  if (error) throw new Error(`Could not load crew settings: ${error.message}`);
  return {
    reminders: (reminders.data ?? []).map((r) => ({ id: r.id, daysBefore: r.days_before, time: r.send_time.slice(0, 5) })),
    timeZone: company.data?.time_zone ?? null,
    workerLeadersAllowed: company.data?.worker_leaders_allowed ?? false,
    pushKinds: (company.data?.push_kinds ?? []).filter(isNoticeKind),
  };
}

/** The warranty page's address part and every uploaded version, newest first, with links to open them. */
export async function getWarranty(companyId: string) {
  const supabase = await createClient();
  const [company, versions] = await Promise.all([
    supabase.from("companies").select("warranty_slug").eq("id", companyId).single(),
    supabase
      .from("company_warranties")
      .select("id, storage_path, created_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
  ]);
  if (company.error) throw new Error(`Could not load the warranty: ${company.error.message}`);
  if (versions.error) throw new Error(`Could not load the warranty: ${versions.error.message}`);
  const signed = versions.data.length
    ? await supabase.storage.from(WARRANTY_BUCKET).createSignedUrls(versions.data.map((v) => v.storage_path), 60 * 60)
    : { data: [] };
  return {
    slug: company.data.warranty_slug,
    versions: versions.data.map((v, i) => ({ id: v.id, createdAt: v.created_at, url: signed.data?.[i]?.signedUrl ?? null })),
  };
}
