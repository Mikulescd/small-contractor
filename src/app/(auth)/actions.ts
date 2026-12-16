"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { friendlyAuthError } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";
import { loginSchema, signupSchema, type LoginInput, type SignupInput } from "@/lib/validation/auth";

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

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${origin}/auth/confirm?next=/onboarding`,
    },
  });
  if (error) return { error: friendlyAuthError(error) };

  // With email confirmation on (production), there's no session until they click the link.
  if (!data.session) {
    return { message: "Check your email for a link to confirm your account." };
  }
  redirect("/onboarding");
}
