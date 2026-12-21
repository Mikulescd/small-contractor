"use server";

import { isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import {
  docusignSchema,
  normalizeWebAddress,
  rolePermissionSchema,
  trainingLinkSchema,
  type DocusignInput,
  type RolePermissionInput,
  type TrainingLinkInput,
} from "@/lib/validation/settings";

const NO_CREDENTIALS = { error: "You don't have permission to change credentials." };

/** Owners only (RLS enforces it too). */
export async function setRolePermission(input: RolePermissionInput): Promise<{ error: string } | undefined> {
  const { membership } = await requireMembership();
  const parsed = rolePermissionSchema.safeParse(input);
  if (!parsed.success || membership.role !== "owner") return { error: "Only owners can change permissions." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_permissions")
    .update({ allowed: parsed.data.allowed })
    .eq("company_id", membership.companyId)
    .eq("role", parsed.data.role)
    .eq("permission", parsed.data.permission)
    .select("role");
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Owners and admins (RLS enforces it too). Blank removes the link. */
export async function saveTrainingLink(input: TrainingLinkInput): Promise<{ error: string } | undefined> {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) return { error: "Only owners and admins can change the training link." };
  const parsed = trainingLinkSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a web address, like https://training.example.com" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .upsert({ company_id: membership.companyId, training_url: normalizeWebAddress(parsed.data.url) || null });
  if (error) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Owners, and admins if switched on (the database function enforces it too). The private key goes to Supabase Vault, encrypted. */
export async function saveDocusign(input: DocusignInput): Promise<{ error: string } | undefined> {
  const { membership } = await requireMembership();
  if (!(await hasPermission(membership, "manage_credentials"))) return NO_CREDENTIALS;
  const parsed = docusignSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the DocuSign details and try again." };

  const { privateKey, ...config } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_integration_credentials", {
    p_company_id: membership.companyId,
    p_provider: "docusign",
    p_config: config,
    p_secret: privateKey || undefined,
  });
  if (error?.code === "22023") return { error: "Paste the private key." };
  if (error) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Owners, and admins if switched on. A database trigger erases the encrypted key as well. */
export async function removeDocusign(): Promise<{ error: string } | undefined> {
  const { membership } = await requireMembership();
  if (!(await hasPermission(membership, "manage_credentials"))) return NO_CREDENTIALS;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("integration_credentials")
    .delete()
    .eq("company_id", membership.companyId)
    .eq("provider", "docusign")
    .select("provider");
  if (error || !data.length) return { error: "Couldn't remove. Please try again." };
  revalidateApp();
}
