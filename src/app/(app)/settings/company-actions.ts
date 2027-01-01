"use server";

import { isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { isLogoPath, LOGO_BUCKET } from "@/lib/files/logo";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { companyProfileSchema, type CompanyProfileInput } from "@/lib/validation/company";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "Only owners and admins can change the company profile." };
const FAILED = { error: "Couldn't save. Please try again." };

/** Owners and admins (RLS enforces it too). */
export async function saveCompanyProfile(input: CompanyProfileInput): Promise<Result> {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return NOT_ALLOWED;
  const parsed = companyProfileSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const { name, phone, email, legalName, address, licenseNumber, warrantyUrl } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .update({
      name,
      phone: phone || null,
      email: email || null,
      legal_name: legalName || null,
      address: address || null,
      license_number: licenseNumber || null,
      warranty_url: warrantyUrl || null,
    })
    .eq("id", membership.companyId)
    .select("id");
  if (error || !data.length) return FAILED;
  revalidateApp();
}

/** Points the company at a logo the browser just uploaded, then deletes the old file. */
export async function saveCompanyLogo(path: string): Promise<Result> {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return NOT_ALLOWED;
  if (typeof path !== "string" || !isLogoPath(path, membership.companyId)) return FAILED;
  return setLogo(membership.companyId, path);
}

export async function removeCompanyLogo(): Promise<Result> {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return NOT_ALLOWED;
  return setLogo(membership.companyId, null);
}

async function setLogo(companyId: string, path: string | null): Promise<Result> {
  const supabase = await createClient();
  const { data: before } = await supabase.from("companies").select("logo_path").eq("id", companyId).maybeSingle();
  const { data, error } = await supabase
    .from("companies")
    .update({ logo_path: path })
    .eq("id", companyId)
    .select("id");
  if (error || !data.length) return FAILED;
  // If this fails, an unused file is left behind; the change itself still worked.
  if (before?.logo_path && before.logo_path !== path) {
    await supabase.storage.from(LOGO_BUCKET).remove([before.logo_path]);
  }
  revalidateApp();
}
