/**
 * Test-only admin access to the LOCAL Supabase (secret key from .env.local), used to set up
 * things the app has no screen for yet, like adding a crew member. Never import from app code.
 */
import { createClient } from "@supabase/supabase-js";

import { PASSWORD, uniqueEmail } from "./helpers";

function adminClient() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // Env may already be set (e.g. CI).
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are needed for this test");
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Adds a crew member to the company owned by `ownerEmail`. Returns their login. */
export async function addCrewMember(ownerEmail: string, fullName: string) {
  const admin = adminClient();
  const { data: users, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const owner = users.users.find((u) => u.email === ownerEmail);
  if (!owner) throw new Error(`No user ${ownerEmail}`);
  const { data: membership, error: mError } = await admin
    .from("memberships")
    .select("company_id")
    .eq("user_id", owner.id)
    .single();
  if (mError) throw mError;

  const email = uniqueEmail("crew");
  const { data: created, error: cError } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (cError) throw cError;
  const { error: insError } = await admin
    .from("memberships")
    .insert({ company_id: membership.company_id, user_id: created.user.id, role: "crew", full_name: fullName });
  if (insError) throw insError;
  return { email };
}
