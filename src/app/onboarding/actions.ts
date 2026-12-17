"use server";

import { redirect } from "next/navigation";

import { getCurrentMembership, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { onboardingSchema, type OnboardingInput } from "@/lib/validation/auth";

export async function createCompany(input: OnboardingInput): Promise<{ error: string } | undefined> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  await requireUser();
  // Already in a company (e.g. double submit or back button): don't create a second one.
  if (await getCurrentMembership()) redirect("/jobs");

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_company", {
    p_name: parsed.data.companyName,
    p_full_name: parsed.data.fullName,
  });
  if (error?.code === "IV428") {
    return { error: "You've been invited to a team. Reload this page to join it." };
  }
  if (error) return { error: "Couldn't create your company. Please try again." };

  redirect("/jobs");
}
