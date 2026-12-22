"use server";

import { headers } from "next/headers";

import { LINK_TOKEN } from "@/lib/agreements/links";
import { createClient } from "@/lib/supabase/server";
import { signSchema, type SignInput } from "@/lib/validation/agreements";

type Result = { error: string } | undefined;

const BAD_LINK = { error: "This link isn't valid. Ask for a new one." };

/** Messages for the link rules (migration 0028). */
function linkError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "AL404":
      return BAD_LINK;
    case "AL409":
      return { error: "This agreement has already been signed." };
    case "AL410":
      return { error: "This link has expired. Ask for a new one." };
    case "AL411":
      return { error: "A newer link was sent for this agreement. Use the newest one." };
    case "AL412":
      return { error: "This agreement was cancelled or declined." };
    case "AG422":
      return { error: "Sign in the box and type your name." };
    default:
      return { error: "Couldn't save. Please try again." };
  }
}

async function signerDetails() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || undefined,
    device: h.get("user-agent")?.slice(0, 500) || undefined,
  };
}

/**
 * Signs as the rep with a link; no sign-in. The link's code is what allows it. The page isn't
 * refreshed afterward, so the rep sees the thank-you message rather than "already signed".
 */
export async function signByLink(token: string, input: SignInput): Promise<Result> {
  if (typeof token !== "string" || !LINK_TOKEN.test(token)) return BAD_LINK;
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your signature and name." };
  const where = await signerDetails();
  const supabase = await createClient();
  const { error } = await supabase.rpc("sign_agreement_by_link", {
    p_token: token,
    p_signature: parsed.data.signature,
    p_name: parsed.data.name,
    p_ip: where.ip,
    p_device: where.device,
  });
  if (error) return linkError(error);
}

export async function declineByLink(token: string, reason: string): Promise<Result> {
  if (typeof token !== "string" || !LINK_TOKEN.test(token) || typeof reason !== "string") return BAD_LINK;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_agreement_by_link", { p_token: token, p_reason: reason.slice(0, 500) });
  if (error) return linkError(error);
}
