"use server";

import { redirect } from "next/navigation";

import { friendlyAuthError } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/routes";
import { createEmailLinkClient, emailLinkTarget } from "@/lib/supabase/email-links";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  signupSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type SignupInput,
} from "@/lib/validation/auth";

export type AuthActionResult = { error: string } | { message: string } | undefined;

export async function signIn(input: LoginInput, next?: string): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: friendlyAuthError(error) };

  redirect(safeNextPath(next));
}

export async function signUp(input: SignupInput): Promise<AuthActionResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const { data, error } = await createEmailLinkClient().auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: await emailLinkTarget("/onboarding"),
    },
  });
  if (error) return { error: friendlyAuthError(error) };

  // With email confirmation on (production), there's no session until they click the link.
  if (!data.session) {
    return { message: "Check your email for a link to confirm your account." };
  }
  // Confirmation off (local): log them in right away.
  const supabase = await createClient();
  const { error: sessionError } = await supabase.auth.setSession(data.session);
  if (sessionError) return { error: friendlyAuthError(sessionError) };
  redirect("/onboarding");
}

/** Forgot password. Answers the same whether or not the account exists, so it can't be used to look people up. */
export async function requestPasswordReset(input: ForgotPasswordInput): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a valid email address." };

  const { error } = await createEmailLinkClient().auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: await emailLinkTarget("/reset-password"),
  });
  if (error) {
    console.error("Password reset email failed:", error.code, error.message);
    // Rate limits and refusals (4xx) can hint that the account exists, so those aren't shown.
    if (!error.status || error.status >= 500) return { error: "Couldn't send the email. Please try again later." };
  }
  return {
    message: `If ${parsed.data.email} has an account, a reset link is on its way. It can take a few minutes. Check your spam folder too.`,
  };
}
