"use server";

import { failedLinkPath } from "@/lib/auth/email-link";
import { safeNextPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

/**
 * Turns an emailed link's tokens into our normal cookie session (Supabase checks the tokens) and
 * returns where to go next. Not redirect(): that rejects the caller's promise, which looks like a failure.
 */
export async function finishEmailLink(accessToken: string, refreshToken: string, next: string | null): Promise<string> {
  const supabase = await createClient();
  const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  return error ? failedLinkPath(next) : safeNextPath(next, "/onboarding");
}
