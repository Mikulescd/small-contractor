"use server";

import { redirect } from "next/navigation";

import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import {
  contactSchema,
  newContactSchema,
  nullIfEmpty,
  propertySchema,
  type ContactInput,
  type NewContactInput,
  type PropertyInput,
} from "@/lib/validation/contact";

export type ActionResult = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change contacts." };
const INVALID = { error: "Check the highlighted fields." };
const FAILED = { error: "Couldn't save. Please try again." };

async function requireStaff() {
  const me = await requireMembership();
  return isStaffRole(me.membership.role) ? me : null;
}

function contactColumns(c: ContactInput) {
  const isBusiness = c.kind === "business";
  return {
    kind: c.kind,
    first_name: nullIfEmpty(c.firstName),
    last_name: nullIfEmpty(c.lastName),
    // Keep a business name only for businesses so the display name is unambiguous.
    business_name: isBusiness ? nullIfEmpty(c.businessName) : null,
    email: nullIfEmpty(c.email),
    phone: nullIfEmpty(c.phone),
    source: nullIfEmpty(c.source),
    notes: nullIfEmpty(c.notes),
  };
}

function propertyColumns(p: PropertyInput) {
  return { street: p.street, city: nullIfEmpty(p.city), state: nullIfEmpty(p.state), zip: nullIfEmpty(p.zip) };
}

export async function createContact(input: NewContactInput): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;
  const parsed = newContactSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const companyId = me.membership.companyId;
  const supabase = await createClient();
  const { data: contact, error } = await supabase
    .from("contacts")
    .insert({ company_id: companyId, ...contactColumns(parsed.data.contact) })
    .select("id")
    .single();
  if (error || !contact) return FAILED;

  const address = parsed.data.address;
  if (address.street) {
    const { error: propertyError } = await supabase
      .from("properties")
      .insert({ company_id: companyId, contact_id: contact.id, ...propertyColumns(address) });
    if (propertyError) {
      // Contact was saved; send them to it so they can add the address again.
      revalidateApp();
      redirect(`/contacts/${contact.id}?error=address`);
    }
  }

  revalidateApp();

  redirect(`/contacts/${contact.id}`);
}

export async function updateContact(id: string, input: ContactInput): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .update(contactColumns(parsed.data))
    .eq("company_id", me.membership.companyId)
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return FAILED;

  revalidateApp();

  redirect(`/contacts/${id}`);
}

export async function deleteContact(id: string): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("id", id)
    .select("id");
  if (error?.code === "23503") {
    return { error: "This contact has jobs, so it can't be deleted. Delete or move the jobs first." };
  }
  if (error || !data?.length) return { error: "Couldn't delete. Please try again." };

  revalidateApp();

  redirect("/contacts");
}

export async function createProperty(contactId: string, input: PropertyInput): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;
  const parsed = propertySchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase
    .from("properties")
    .insert({ company_id: me.membership.companyId, contact_id: contactId, ...propertyColumns(parsed.data) });
  if (error) return FAILED;

  revalidateApp();

  redirect(`/contacts/${contactId}`);
}

export async function updateProperty(contactId: string, propertyId: string, input: PropertyInput): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;
  const parsed = propertySchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .update(propertyColumns(parsed.data))
    .eq("company_id", me.membership.companyId)
    .eq("contact_id", contactId)
    .eq("id", propertyId)
    .select("id");
  if (error || !data?.length) return FAILED;

  revalidateApp();

  redirect(`/contacts/${contactId}`);
}

export async function deleteProperty(contactId: string, propertyId: string): Promise<ActionResult> {
  const me = await requireStaff();
  if (!me) return NOT_ALLOWED;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("contact_id", contactId)
    .eq("id", propertyId)
    .select("id");
  if (error?.code === "23503") {
    return { error: "This address has jobs, so it can't be deleted." };
  }
  if (error || !data?.length) return { error: "Couldn't delete. Please try again." };

  revalidateApp();

  redirect(`/contacts/${contactId}`);
}
