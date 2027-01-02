"use server";

import { LINK_TOKEN } from "@/lib/agreements/links";
import { signerDetails } from "@/lib/request-signer";
import { createClient } from "@/lib/supabase/server";
import { marksCoverBoxes, ownerSignSchema, type OwnerSignInput } from "@/lib/validation/contract-sign";

type Result = { error: string } | undefined;

/** Messages for the link rules (migration 0035). */
function linkError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "CL404":
      return { error: "This link isn't valid. Ask for a new one." };
    case "CL409":
      return { error: "You've already signed this contract." };
    case "CL410":
      return { error: "This link has expired. Ask for a new one." };
    case "CL411":
      return { error: "A newer link was sent. Use the newest one." };
    case "CL412":
      return { error: "This contract was cancelled." };
    case "CD409":
      return { error: "It isn't your turn to sign yet. Please wait for the first owner to sign." };
    case "CD422":
      return { error: "Sign every box that's yours and type your name." };
    default:
      return { error: "Couldn't save. Please try again." };
  }
}

/**
 * An owner signs with their link; no sign-in. The link's code is what allows it. The page isn't
 * refreshed afterward, so they see the thank-you message rather than "already signed".
 */
export async function signContractByLink(token: string, input: OwnerSignInput): Promise<Result> {
  if (typeof token !== "string" || !LINK_TOKEN.test(token)) return { error: "This link isn't valid. Ask for a new one." };
  const parsed = ownerSignSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the signatures and name." };
  const supabase = await createClient();
  // Every one of the signer's boxes needs its own signature (the database checks too).
  const { data } = await supabase.rpc("open_customer_sign_link", { p_token: token });
  const link = data?.[0];
  const fields = (Array.isArray(link?.fields) ? link.fields : []) as { id: string; key: string }[];
  if (link?.signer && !marksCoverBoxes(fields, link.signer, parsed.data.marks)) {
    return { error: "Sign every box that's yours first." };
  }
  const where = await signerDetails();
  const { error } = await supabase.rpc("sign_customer_document_by_link", {
    p_token: token,
    p_name: parsed.data.name,
    p_signature: parsed.data.signature,
    p_initials: parsed.data.initials ?? null,
    p_marks: parsed.data.marks,
    p_ip: where.ip,
    p_device: where.device,
  } as never);
  if (error) return linkError(error);
}
