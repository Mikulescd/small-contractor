import "server-only";

import { notFound } from "next/navigation";

import { requireMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { contactSearchPattern } from "./format";

export const CONTACT_LIST_LIMIT = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Contacts for the current company, alphabetical, optionally filtered by a search query. */
export async function listContacts(query: string | undefined) {
  const { membership } = await requireMembership();
  const supabase = await createClient();

  let request = supabase
    .from("contacts")
    .select("id, kind, display_name, phone, email, properties(city, state)")
    .eq("company_id", membership.companyId)
    .order("display_name")
    .limit(CONTACT_LIST_LIMIT);

  const pattern = contactSearchPattern(query);
  if (pattern) request = request.ilike("search_text", pattern);

  const { data, error } = await request;
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  return data;
}

/** One contact with its properties, or a 404 (also for other companies' contacts). */
export async function getContact(id: string) {
  if (!UUID_RE.test(id)) notFound();
  const { membership } = await requireMembership();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("contacts")
    .select("*, properties(*)")
    .eq("company_id", membership.companyId)
    .eq("id", id)
    .order("created_at", { referencedTable: "properties" })
    .maybeSingle();

  if (error) throw new Error(`Could not load contact: ${error.message}`);
  if (!data) notFound();
  return data;
}

export async function getProperty(contactId: string, propertyId: string) {
  if (!UUID_RE.test(contactId) || !UUID_RE.test(propertyId)) notFound();
  const { membership } = await requireMembership();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("properties")
    .select("*, contacts(display_name)")
    .eq("company_id", membership.companyId)
    .eq("contact_id", contactId)
    .eq("id", propertyId)
    .maybeSingle();

  if (error) throw new Error(`Could not load property: ${error.message}`);
  if (!data) notFound();
  return data;
}
