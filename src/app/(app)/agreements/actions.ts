"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { formatDate, type FieldValues } from "@/lib/agreements/fields";
import { signedPathFor } from "@/lib/agreements/files";
import { LINK_METHODS, linkEmail, linkText, newLinkToken, signingUrl, type LinkMethod } from "@/lib/agreements/links";
import { AGREEMENT_BUCKET, getAgreement, getLinkDays, getTemplate } from "@/lib/agreements/queries";
import { inspectPdf, sha256Hex, stampAgreement } from "@/lib/agreements/stamp";
import { METHOD_LABELS } from "@/lib/agreements/status";
import { requireMembership } from "@/lib/auth/session";
import { requestOrigin } from "@/lib/request-origin";
import { revalidateApp } from "@/lib/revalidate";
import { formatRate } from "@/lib/sales/rates";
import { todayIn } from "@/lib/schedule/dates";
import { companyTimeZone } from "@/lib/schedule/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { signSchema, type SignInput } from "@/lib/validation/agreements";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to do that." };
const ALREADY_SIGNED = { error: "This agreement has already been signed." };
const isId = (value: unknown) => z.uuid().safeParse(value).success;
const isDate = (value: unknown) => z.iso.date().safeParse(value).success;

/** Messages for the database's rules (migrations 0025, 0027 and 0028). */
function agreementError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "AG404":
      return { error: "That agreement isn't available. Refresh the page." };
    case "AG409":
      return { error: "This agreement has already moved on. Refresh the page." };
    case "AG422":
      return { error: "Check the date, signature and file, then try again." };
    case "AL404":
      return { error: "This link isn't valid. Ask for a new one." };
    case "AL409":
      return ALREADY_SIGNED;
    case "AL410":
      return { error: "This link has expired. Ask for a new one." };
    case "AL411":
      return { error: "A newer link was sent for this agreement. Use the newest one." };
    case "AL412":
      return { error: "This agreement was cancelled or declined." };
    case "AG424":
      return { error: "Set up the agreement template in Sales settings first." };
    case "ST422":
      return { error: "Only sales reps have a tier. Refresh the page and try again." };
    case "ST423":
      return { error: "That tier is no longer available. Refresh the page and pick another." };
    case "42501":
      return NOT_ALLOWED;
    default:
      return { error: "Couldn't save. Please try again." };
  }
}

async function salesManager() {
  const me = await requireMembership();
  return (await hasPermission(me.membership, "manage_sales")) ? me : null;
}

/** Where the signer is, for the signing record. Vercel adds the address; the browser names itself. */
async function signerDetails() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null,
    device: h.get("user-agent")?.slice(0, 500) || null,
  };
}

export type TierOutcome = "set" | "sent" | "same" | "cancelled";

/**
 * Picks a sales rep's tier. With a ready agreement template this usually sends them an agreement,
 * and the tier changes once both have signed (assign_rep_tier, migration 0027).
 * `send`: send a new agreement even for the tier they have.
 */
export async function assignRepTier(
  userId: string,
  tierId: string,
  effectiveDate: string | null,
  send = false,
): Promise<{ error: string } | { needsDate: true } | { outcome: TierOutcome }> {
  const me = await salesManager();
  if (!me || !isId(userId) || !isId(tierId) || (effectiveDate !== null && !isDate(effectiveDate))) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assign_rep_tier", {
    p_company_id: me.membership.companyId,
    p_user_id: userId,
    p_tier_id: tierId,
    p_effective_date: effectiveDate ?? undefined,
    p_send: send,
  });
  if (error) {
    if (error.code === "AG422") return effectiveDate ? { error: "Check the effective date." } : { needsDate: true };
    return agreementError(error);
  }
  revalidateApp();
  return { outcome: data as TierOutcome };
}

export async function cancelAgreement(agreementId: string): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(agreementId)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_agreement", { p_agreement_id: agreementId });
  if (error) return agreementError(error);
  revalidateApp();
}

export async function declineAgreement(agreementId: string, reason: string): Promise<Result> {
  await requireMembership();
  if (!isId(agreementId) || typeof reason !== "string") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_agreement", { p_agreement_id: agreementId, p_reason: reason.slice(0, 500) });
  if (error) return agreementError(error);
  revalidateApp();
}

/**
 * Signs as the rep (their own agreement) or as an owner (after the rep). The owner's signature
 * finishes it: the PDF is made with both signatures and a signing record, saved, and then recorded.
 */
export async function signAgreement(agreementId: string, input: SignInput): Promise<Result> {
  const me = await requireMembership();
  const parsed = signSchema.safeParse(input);
  if (!isId(agreementId)) return NOT_ALLOWED;
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your signature and name." };
  const { companyId } = me.membership;
  const agreement = await getAgreement(companyId, agreementId);
  if (!agreement) return { error: "That agreement isn't available. Refresh the page." };
  const supabase = await createClient();
  const where = await signerDetails();

  const repsOwn = agreement.userId === me.id;
  if (repsOwn && (agreement.status === "waiting_owner" || agreement.status === "signed") && me.membership.role !== "owner") {
    return ALREADY_SIGNED;
  }
  if (agreement.status === "waiting_rep") {
    if (!repsOwn) return NOT_ALLOWED;
    const { error } = await supabase.rpc("sign_agreement_as_rep", {
      p_agreement_id: agreementId,
      p_signature: parsed.data.signature,
      p_name: parsed.data.name,
      p_ip: where.ip ?? undefined,
      p_device: where.device ?? undefined,
    });
    // Signed some other way (a link) a moment ago.
    if (error?.code === "AG409") return ALREADY_SIGNED;
    if (error) return agreementError(error);
    revalidateApp();
    return;
  }

  if (agreement.status !== "waiting_owner") return { error: "This agreement has already moved on. Refresh the page." };
  if (me.membership.role !== "owner") return { error: "Only an owner signs for the company." };
  const template = agreement.templateId ? await getTemplate(companyId, agreement.templateId) : null;
  if (!template || !agreement.repSignature) return { error: "The agreement template is missing. Contact support." };

  const { data: file, error: downloadError } = await supabase.storage.from(AGREEMENT_BUCKET).download(template.storagePath);
  if (downloadError || !file) return { error: "Couldn't open the agreement template. Please try again." };
  const templateBytes = new Uint8Array(await file.arrayBuffer());
  if (sha256Hex(templateBytes) !== agreement.templateSha256) {
    return { error: "The agreement template file changed after this was sent. Cancel it and send a new one." };
  }

  const zone = await companyTimeZone(companyId);
  const signedAt = new Date();
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "long", timeZone: zone }).format(new Date(iso));
  const values: FieldValues = {
    effectiveDate: agreement.effectiveDate,
    rateBp: agreement.rateBp,
    tierName: agreement.tierName,
    companyName: me.membership.companyName,
    rep: {
      name: agreement.repSignedName,
      date: agreement.repSignedAt ? todayIn(zone, new Date(agreement.repSignedAt)) : null,
    },
    owner: { name: parsed.data.name, title: parsed.data.title || null, date: todayIn(zone, signedAt) },
  };
  const record = {
    heading: "Signing record",
    lines: [
      agreement.title,
      `Agreement ID: ${agreement.id}`,
      `Company: ${me.membership.companyName}`,
      `Sales rep: ${[agreement.repName, agreement.repEmail].filter(Boolean).join(", ") || "Unknown"}`,
      agreement.tierName && agreement.rateBp !== null
        ? `Tier: ${agreement.tierName}, commission rate ${formatRate(agreement.rateBp)}`
        : "",
      `Effective date: ${formatDate(agreement.effectiveDate)}`,
      "",
      `Sales rep signed as "${agreement.repSignedName}" on ${agreement.repSignedAt ? when(agreement.repSignedAt) : "unknown"}` +
        `${agreement.repMethod ? `, ${METHOD_LABELS[agreement.repMethod]}` : ""}. ` +
        `Address: ${agreement.repIp ?? "unknown"}. Device: ${agreement.repDevice ?? "unknown"}.`,
      `Owner signed as "${parsed.data.name}"${parsed.data.title ? `, ${parsed.data.title}` : ""} on ${when(signedAt.toISOString())}. ` +
        `Address: ${where.ip ?? "unknown"}. Device: ${where.device ?? "unknown"}.`,
      "",
      "Both signers agreed to sign electronically, and that their electronic signature counts the same as a handwritten one.",
      `Template fingerprint (SHA-256): ${agreement.templateSha256}`,
      "Signed in ContractorCRM. The fingerprint of this finished file is saved with the agreement, so any later change to it can be detected.",
    ],
  };

  let pdf: Uint8Array;
  try {
    pdf = await stampAgreement({
      template: templateBytes,
      fields: template.fields,
      values,
      signatures: { rep: agreement.repSignature, owner: parsed.data.signature },
      record,
    });
  } catch (e) {
    console.error("Agreement PDF failed:", e);
    return { error: "Couldn't make the signed PDF. Please try again." };
  }

  const path = signedPathFor(companyId, agreement.id, crypto.randomUUID());
  const bucket = supabase.storage.from(AGREEMENT_BUCKET);
  const { error: uploadError } = await bucket.upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) return { error: "Couldn't save the signed PDF. Please try again." };
  const { error } = await supabase.rpc("sign_agreement_as_owner", {
    p_agreement_id: agreement.id,
    p_signature: parsed.data.signature,
    p_name: parsed.data.name,
    p_title: parsed.data.title ?? "",
    p_signed_at: signedAt.toISOString(),
    p_file_path: path,
    p_file_sha256: sha256Hex(pdf),
    p_ip: where.ip ?? undefined,
    p_device: where.device ?? undefined,
  });
  if (error) {
    await bucket.remove([path]);
    return agreementError(error);
  }
  revalidateApp();
}

/**
 * Records a copy signed on paper or elsewhere. The browser has already uploaded the PDF to
 * {company}/agreements/{new id}/{new id}.pdf; this checks it and marks the rep signed.
 */
export async function attachSignedAgreement(userId: string, effectiveDate: string, title: string, path: string): Promise<Result> {
  const me = await salesManager();
  if (!me || !isId(userId) || typeof path !== "string" || typeof title !== "string") return NOT_ALLOWED;
  const { companyId } = me.membership;
  if (!new RegExp(`^${companyId}/agreements/[0-9a-f-]{36}/[0-9a-f-]{36}\\.pdf$`).test(path)) return NOT_ALLOWED;
  const supabase = await createClient();
  const bucket = supabase.storage.from(AGREEMENT_BUCKET);
  const fail = async (message: string) => {
    await bucket.remove([path]);
    return { error: message };
  };
  if (!isDate(effectiveDate)) return fail("Choose the effective date.");

  const { data: file, error: downloadError } = await bucket.download(path);
  if (downloadError || !file) return fail("The upload didn't finish. Please try again.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = await inspectPdf(bytes, { allowTurned: true });
  if ("error" in checked) return fail(checked.error);

  const { error } = await supabase.rpc("attach_signed_agreement", {
    p_company_id: companyId,
    p_user_id: userId,
    p_title: title.trim() || "Independent Contractor Agreement",
    p_effective_date: effectiveDate,
    p_file_path: path,
    p_file_sha256: sha256Hex(bytes),
  });
  if (error) return fail(agreementError(error).error);
  revalidateApp();
}

export type SigningLink = { url: string; until: string; text: string; subject: string; body: string };

/**
 * A link the rep can sign with, without signing in, to send by text or email (migration 0028).
 * A newer link replaces older ones; it works for the company's link-days setting.
 */
export async function createSigningLink(agreementId: string, method: LinkMethod): Promise<{ error: string } | SigningLink> {
  const me = await salesManager();
  if (!me || !isId(agreementId) || !LINK_METHODS.includes(method)) return NOT_ALLOWED;
  const { companyId, companyName, fullName } = me.membership;
  const agreement = await getAgreement(companyId, agreementId);
  if (!agreement) return { error: "That agreement isn't available. Refresh the page." };
  if (agreement.status !== "waiting_rep") return { error: "This agreement isn't waiting for the rep. Refresh the page." };
  const template = agreement.templateId ? await getTemplate(companyId, agreement.templateId) : null;
  if (!template) return { error: "The agreement template is missing. Contact support." };

  const supabase = await createClient();
  const [days, zone, origin] = await Promise.all([getLinkDays(companyId), companyTimeZone(companyId), requestOrigin()]);
  // The rep isn't signed in, so the signing page reads the template through a storage link that
  // lasts as long as the signing link (plus an hour).
  const { data: signed, error: urlError } = await supabase.storage
    .from(AGREEMENT_BUCKET)
    .createSignedUrl(template.storagePath, days * 86400 + 3600);
  if (urlError || !signed) return { error: "Couldn't make the link. Please try again." };

  const { token, hash } = newLinkToken();
  const { data: expiresAt, error } = await supabase.rpc("create_agreement_link", {
    p_agreement_id: agreement.id,
    p_method: method,
    p_token_hash: hash,
    p_template_url: signed.signedUrl,
  });
  if (error || !expiresAt) return error ? agreementError(error) : { error: "Couldn't make the link. Please try again." };

  const url = signingUrl(origin, token);
  const until = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(
    new Date(expiresAt),
  );
  const input = { url, title: agreement.title, companyName, repName: agreement.repName, senderName: fullName, until };
  return { url, until, text: linkText(input), ...linkEmail(input) };
}
