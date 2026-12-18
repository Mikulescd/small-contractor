"use server";

import { redirect } from "next/navigation";

import { friendlyAuthError } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { newPasswordSchema, type NewPasswordInput } from "@/lib/validation/auth";

export async function updatePassword(input: NewPasswordInput): Promise<{ error: string } | undefined> {
  const parsed = newPasswordSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };
  await requireUser();

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: friendlyAuthError(error) };

  // A reset often means a lost phone or a leaked password: log out every other device.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
  if (signOutError) console.error("Password changed, but other sessions were not ended:", signOutError.message);
  redirect("/jobs");
}
