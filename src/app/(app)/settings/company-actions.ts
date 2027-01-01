"use server";

import { isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { isLogoPath, LOGO_BUCKET } from "@/lib/files/logo";
import { isWarrantyPath, isWarrantySlug, WARRANTY_BUCKET, WARRANTY_LINK_SECONDS } from "@/lib/files/warranty";
import { warrantyPages } from "@/lib/files/warranty-pdf";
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
  await refreshPublicLogo(companyId);
  revalidateApp();
}

/**
 * The public warranty page can't read storage itself, so it gets a long-lived link to the current
 * logo, made here with the owner's or admin's access. Best effort: the page works without a logo.
 */
async function refreshPublicLogo(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("logo_path").eq("id", companyId).maybeSingle();
  const signed = data?.logo_path
    ? await supabase.storage.from(LOGO_BUCKET).createSignedUrl(data.logo_path, WARRANTY_LINK_SECONDS)
    : null;
  await supabase
    .from("companies")
    .update({ logo_public_url: signed?.data?.signedUrl ?? null })
    .eq("id", companyId);
}

/** Saves a warranty PDF the browser just uploaded as the newest version. Earlier ones are kept. */
export async function saveWarrantyFile(path: string): Promise<Result> {
  const { id: userId, membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return NOT_ALLOWED;
  if (typeof path !== "string" || !isWarrantyPath(path, membership.companyId)) return FAILED;
  const supabase = await createClient();
  const bucket = supabase.storage.from(WARRANTY_BUCKET);

  const { data: file } = await bucket.download(path);
  const checked = file ? await warrantyPages(new Uint8Array(await file.arrayBuffer())) : { error: FAILED.error };
  if ("error" in checked) {
    await bucket.remove([path]);
    return { error: checked.error };
  }
  const signed = await bucket.createSignedUrl(path, WARRANTY_LINK_SECONDS);
  if (!signed.data) return FAILED;
  const { error } = await supabase.from("company_warranties").insert({
    company_id: membership.companyId,
    storage_path: path,
    file_url: signed.data.signedUrl,
    pages: checked.pages,
    created_by: userId,
  });
  if (error) {
    await bucket.remove([path]);
    return FAILED;
  }
  await refreshPublicLogo(membership.companyId);
  revalidateApp();
}

/** The last part of the page's address. It stays the same when the PDF is replaced. */
export async function saveWarrantySlug(slug: string): Promise<Result> {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return NOT_ALLOWED;
  const value = typeof slug === "string" ? slug.trim().toLowerCase() : "";
  if (!isWarrantySlug(value)) {
    return { error: "Use 3 to 50 lowercase letters, numbers and dashes, starting and ending with a letter or number." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .update({ warranty_slug: value })
    .eq("id", membership.companyId)
    .select("id");
  if (error?.code === "23505") return { error: "Another company already uses that address. Try another." };
  if (error || !data.length) return FAILED;
  await refreshPublicLogo(membership.companyId);
  revalidateApp();
}
