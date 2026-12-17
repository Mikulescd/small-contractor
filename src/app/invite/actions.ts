"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { inviteErrorMessage } from "@/lib/team/errors";

/** Joins the invited company. The database checks the signed-in email matches the invite. */
export async function acceptInvitation(invitationId: string): Promise<{ error: string }> {
  if (!z.uuid().safeParse(invitationId).success) return { error: inviteErrorMessage({ code: "IV404" }) };
  await requireUser();

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", { p_invitation_id: invitationId });
  if (error) return { error: inviteErrorMessage(error) };

  revalidateApp();
  redirect("/jobs");
}
