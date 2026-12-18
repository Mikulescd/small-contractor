import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing page for links in Supabase emails (confirm signup, magic link, reset).
 * Only for custom email templates and emails sent before /auth/callback existed, which is where
 * our emails point now.
 * Handles both the PKCE `code` flow and the `token_hash` flow.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"), "/onboarding");
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }

  const isReset = type === "recovery" || next === "/reset-password";
  const failed = isReset ? "/forgot-password?error=link" : "/login?error=confirm";
  return NextResponse.redirect(new URL(ok ? next : failed, request.url));
}
