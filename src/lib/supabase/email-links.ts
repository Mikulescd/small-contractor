import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";
import { getPublicEnv } from "@/lib/env";
import { requestOrigin } from "@/lib/request-origin";

/**
 * Client for requests that make Supabase send an email (signup, password reset).
 *
 * Our normal server client uses PKCE, whose links only work in the browser that asked for the
 * email. That breaks a reset sent by a teammate, or a signup confirmed on another device. The
 * implicit flow's links work anywhere, with Supabase's default email templates (the free plan
 * can't change those). They land on /auth/callback. This client never touches cookies.
 */
export function createEmailLinkClient() {
  const env = getPublicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Where an emailed link should bring people: logged in, then on to `next`. */
export async function emailLinkTarget(next: "/onboarding" | "/reset-password"): Promise<string> {
  return `${await requestOrigin()}/auth/callback?next=${next}`;
}
