"use server";

import { z } from "zod";

import { newLinkToken } from "@/lib/agreements/links";
import { sha256Hex } from "@/lib/agreements/stamp";
import { requireMembership } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/auth/roles";
import { finishDocument, fillDocument, nextSigner } from "@/lib/contracts/document-pdf";
import { documentSignatureImages, getCustomerDocument, jobContractData } from "@/lib/contracts/documents";
import { CONTRACT_SIGNER_LABELS, type ContractSigner, type ContractValues } from "@/lib/contracts/fields";
import { CONTRACT_BUCKET } from "@/lib/contracts/files";
import { contractCopyUrl, contractSignUrl, copyLinkEmail, signLinkEmail, signLinkText } from "@/lib/contracts/links";
import { requestOrigin } from "@/lib/request-origin";
import { signerDetails } from "@/lib/request-signer";
import { revalidateApp } from "@/lib/revalidate";
import { todayIn } from "@/lib/schedule/dates";
import { companyTimeZone } from "@/lib/schedule/queries";
import { getLinkDays } from "@/lib/agreements/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import {
  contractSignSchema,
  marksCoverBoxes,
  ownerSignSchema,
  type ContractSignInput,
  type OwnerSignInput,
} from "@/lib/validation/contract-sign";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You can't do that on this job." };
const GONE = { error: "That document isn't available. Refresh the page." };
const isId = (value: unknown) => z.uuid().safeParse(value).success;

/** Messages for the document rules (migration 0035). */
function documentError(error: { code?: string }): { error: string } {
  switch (error.code) {
    case "CD404":
      return GONE;
    case "CD409":
      return { error: "It isn't that person's turn to sign, or the document changed. Refresh the page." };
    case "CD422":
      return { error: "Something was missing. Check the signature, initials and name, then try again." };
    case "CD423":
      return { error: "This job already has a document being signed. Cancel it first to make a new one." };
    default:
      return { error: "Couldn't save. Please try again." };
  }
}

async function staff() {
  const me = await requireMembership();
  return isStaffRole(me.membership.role) ? me : null;
}

const documentPath = (companyId: string, documentId: string) => `${companyId}/documents/${documentId}/${crypto.randomUUID()}.pdf`;

/**
 * Makes the customer document for a ready job: fills each of its contracts with the job's details,
 * joins them into one PDF and saves it with a copy of the details. Signing starts with Owner 1.
 */
export async function createCustomerDocument(jobId: string): Promise<{ error: string } | { id: string }> {
  const me = await staff();
  if (!me || !isId(jobId)) return NOT_ALLOWED;
  const { companyId } = me.membership;
  const data = await jobContractData(companyId, jobId);
  if (!data) return NOT_ALLOWED;
  if (data.missing.length) return { error: "This job isn't ready for a contract yet. Fix what's still needed first." };

  const supabase = await createClient();
  const bucket = supabase.storage.from(CONTRACT_BUCKET);
  const parts = [];
  for (const t of data.templates) {
    const { data: file, error } = await bucket.download(t.storagePath);
    if (error || !file) return { error: `Couldn't open “${t.name}”. Please try again.` };
    parts.push({ bytes: new Uint8Array(await file.arrayBuffer()), fields: t.fields });
  }
  let filled: Awaited<ReturnType<typeof fillDocument>>;
  try {
    filled = await fillDocument(parts, data.values);
  } catch (e) {
    console.error("Customer document failed:", e);
    return { error: "Couldn't fill in the contract. Please try again." };
  }
  if (filled.pages.length > 200) return { error: "The contracts have more than 200 pages together. Remove one and try again." };

  const id = crypto.randomUUID();
  const path = documentPath(companyId, id);
  const { error: uploadError } = await bucket.upload(path, filled.pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) return { error: "Couldn't save the document. Please try again." };
  const { error } = await supabase.rpc("create_customer_document", {
    p_id: id,
    p_job_id: jobId,
    p_template_ids: data.templates.map((t) => t.id),
    p_title: data.templates.map((t) => t.name).join(", ").slice(0, 300),
    p_details: data.values as never,
    p_pages: filled.pages as never,
    p_fields: filled.fields as never,
    p_filled_path: path,
    p_filled_sha256: sha256Hex(filled.pdf),
    p_has_owner2: data.values.owner2 !== null,
  });
  if (error) {
    await bucket.remove([path]);
    return documentError(error);
  }
  revalidateApp();
  return { id };
}

export async function cancelCustomerDocument(documentId: string): Promise<Result> {
  const me = await staff();
  if (!me || !isId(documentId)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_customer_document", { p_document_id: documentId });
  if (error) return documentError(error);
  revalidateApp();
}

/** Boxes for the signer's initials mean initials are needed. */
function checkInput(input: ContractSignInput, needsInitials: boolean): { error: string } | ContractSignInput {
  const parsed = contractSignSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the signature and name." };
  if (needsInitials && !parsed.data.initials) return { error: "Add initials in the initials box first." };
  return parsed.data;
}

const hasInitialsBox = (fields: { key: string }[], signer: ContractSigner) => fields.some((f) => f.key === `${signer}_initials`);

/** An owner signs on this phone, each of their boxes separately. */
export async function signDocumentInPerson(documentId: string, signer: "owner1" | "owner2", input: OwnerSignInput): Promise<Result> {
  const me = await staff();
  if (!me || !isId(documentId) || (signer !== "owner1" && signer !== "owner2")) return NOT_ALLOWED;
  const doc = await getCustomerDocument(me.membership.companyId, documentId);
  if (!doc) return GONE;
  const parsed = ownerSignSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the signatures and name." };
  const checked = parsed.data;
  if (!marksCoverBoxes(doc.fields, signer, checked.marks)) return { error: "Sign every box that's yours first." };
  const where = await signerDetails();
  const supabase = await createClient();
  const { error } = await supabase.rpc("sign_customer_document_in_person", {
    p_document_id: documentId,
    p_signer: signer,
    p_name: checked.name,
    p_signature: checked.signature,
    p_initials: checked.initials ?? null,
    p_marks: checked.marks,
    p_ip: where.ip,
    p_device: where.device,
  } as never);
  if (error) return documentError(error);
  revalidateApp();
}

/** The job's sales rep signs. */
export async function signDocumentAsRep(documentId: string, input: ContractSignInput): Promise<Result> {
  const me = await staff();
  if (!me || !isId(documentId)) return NOT_ALLOWED;
  const doc = await getCustomerDocument(me.membership.companyId, documentId);
  if (!doc) return GONE;
  if (doc.repUserId !== me.id) return { error: "Only the job's sales rep signs here." };
  const checked = checkInput(input, hasInitialsBox(doc.fields, "rep"));
  if ("error" in checked) return checked;
  const where = await signerDetails();
  const supabase = await createClient();
  const { error } = await supabase.rpc("sign_customer_document_as_rep", {
    p_document_id: documentId,
    p_name: checked.name,
    p_signature: checked.signature,
    p_initials: checked.initials ?? null,
    p_ip: where.ip,
    p_device: where.device,
  } as never);
  if (error) return documentError(error);
  revalidateApp();
}

const METHOD_WORDS = { in_person: "in person", app: "in ContractorCRM", text: "with a link sent by text", email: "with a link sent by email" };

/**
 * The company signs last: stamps everyone's signatures, initials and dates onto the filled PDF, adds
 * the signing record, saves the finished file, and the job moves to Signed.
 */
export async function signDocumentForCompany(documentId: string, input: ContractSignInput): Promise<Result> {
  const me = await staff();
  if (!me || !isId(documentId)) return NOT_ALLOWED;
  const { companyId } = me.membership;
  if (!(await hasPermission(me.membership, "sign_contracts"))) return { error: "You can't sign customer contracts for the company." };
  const doc = await getCustomerDocument(companyId, documentId);
  if (!doc || doc.status !== "signing") return GONE;
  if (nextSigner(doc.hasOwner2, doc.signatures.map((s) => s.signer)) !== "company") {
    return { error: "The customer and sales rep sign before the company. Refresh the page." };
  }
  const checked = checkInput(input, hasInitialsBox(doc.fields, "company"));
  if ("error" in checked) return checked;

  const supabase = await createClient();
  const bucket = supabase.storage.from(CONTRACT_BUCKET);
  const [file, images, zone, mine, where] = await Promise.all([
    bucket.download(doc.filledPath),
    documentSignatureImages(companyId, documentId),
    companyTimeZone(companyId),
    supabase.from("memberships").select("job_title").eq("company_id", companyId).eq("user_id", me.id).maybeSingle(),
    signerDetails(),
  ]);
  if (file.error || !file.data) return { error: "Couldn't open the document. Please try again." };
  const filled = new Uint8Array(await file.data.arrayBuffer());
  if (sha256Hex(filled) !== doc.filledSha256) return { error: "The document's file changed after it was made. Cancel it and make a new one." };

  const now = new Date();
  const title = mine.data?.job_title ?? null;
  const signedOn: ContractValues["signedOn"] = { company: todayIn(zone, now) };
  for (const s of doc.signatures) signedOn[s.signer] = todayIn(zone, new Date(s.signedAt));
  const values: ContractValues = {
    ...doc.details,
    signedOn,
    contractDate: doc.contractDate,
    cancelBy: doc.cancelBy,
    companySigner: { name: checked.name, title },
  };
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "long", timeZone: zone }).format(new Date(iso));
  const line = (label: string, name: string, at: string, how: string, ip: string | null | undefined, device: string | null | undefined) =>
    `${label} signed as "${name}" on ${when(at)}, ${how}. Address: ${ip ?? "unknown"}. Device: ${device ?? "unknown"}.`;
  // Owners sign each box on its own; the time is the signer's phone clock.
  const pageOf = new Map(doc.fields.map((f) => [f.id, f.page + 1]));
  const boxLines = (signer: ContractSigner) =>
    images.placed
      .filter((m) => m.signer === signer)
      .map((m) => `   ${m.kind === "initials" ? "Initials" : "Signature"} on page ${pageOf.get(m.field) ?? "?"}, placed ${when(m.placedAt)}.`);
  const record = {
    heading: "Signing record",
    lines: [
      doc.title,
      `Document ID: ${doc.id}`,
      `Company: ${doc.details.company.name}`,
      `Property: ${doc.details.propertyAddress ?? "Unknown"}`,
      doc.contractDate ? `Contract date: ${doc.contractDate}. Last day to cancel: ${doc.cancelBy ?? "unknown"}.` : "",
      "",
      ...doc.signatures.flatMap((s) => [
        line(CONTRACT_SIGNER_LABELS[s.signer], s.name, s.signedAt, METHOD_WORDS[s.method], s.ip, s.device),
        ...boxLines(s.signer),
      ]),
      line(CONTRACT_SIGNER_LABELS.company, `${checked.name}${title ? `, ${title}` : ""}`, now.toISOString(), METHOD_WORDS.app, where.ip, where.device),
      "",
      "Every signer agreed to sign electronically, and that their electronic signature counts the same as a handwritten one.",
      ...doc.parts.map((p) => `Contract "${p.name}" fingerprint (SHA-256): ${p.templateSha256}`),
      `Filled document fingerprint (SHA-256): ${doc.filledSha256}`,
      "Signed in ContractorCRM. The fingerprint of this finished file is saved with the document, so any later change to it can be detected.",
    ],
  };

  let pdf: Uint8Array;
  try {
    pdf = await finishDocument({
      filled,
      fields: doc.fields,
      values,
      signatures: { ...images.signatures, company: checked.signature },
      initials: { ...images.initials, ...(checked.initials ? { company: checked.initials } : {}) },
      marks: images.marks,
      record,
    });
  } catch (e) {
    console.error("Signed document failed:", e);
    return { error: "Couldn't make the signed PDF. Please try again." };
  }

  const path = documentPath(companyId, doc.id);
  const { error: uploadError } = await bucket.upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) return { error: "Couldn't save the signed PDF. Please try again." };
  const { error } = await supabase.rpc("finish_customer_document", {
    p_document_id: doc.id,
    p_name: checked.name,
    p_title: title ?? "",
    p_signature: checked.signature,
    p_initials: checked.initials ?? null,
    p_file_path: path,
    p_file_sha256: sha256Hex(pdf),
    p_ip: where.ip,
    p_device: where.device,
  } as never);
  if (error) {
    await bucket.remove([path]);
    return documentError(error);
  }
  revalidateApp();
}

export type CustomerLink = { url: string; until: string; text: string; subject: string; body: string };

/** A link for an owner to sign without signing in, sent by text or email. A newer link replaces older ones. */
export async function createOwnerSignLink(
  documentId: string,
  signer: "owner1" | "owner2",
  method: "text" | "email",
): Promise<{ error: string } | CustomerLink> {
  const me = await staff();
  if (!me || !isId(documentId) || !["owner1", "owner2"].includes(signer) || !["text", "email"].includes(method)) return NOT_ALLOWED;
  const { companyId, fullName } = me.membership;
  const doc = await getCustomerDocument(companyId, documentId);
  if (!doc || doc.status !== "signing") return GONE;
  const supabase = await createClient();
  const [days, zone, origin] = await Promise.all([getLinkDays(companyId), companyTimeZone(companyId), requestOrigin()]);
  const { data: signed, error: urlError } = await supabase.storage
    .from(CONTRACT_BUCKET)
    .createSignedUrl(doc.filledPath, days * 86400 + 3600);
  if (urlError || !signed) return { error: "Couldn't make the link. Please try again." };
  const { token, hash } = newLinkToken();
  const { data: expiresAt, error } = await supabase.rpc("create_customer_sign_link", {
    p_document_id: doc.id,
    p_signer: signer,
    p_method: method,
    p_token_hash: hash,
    p_pdf_url: signed.signedUrl,
  });
  if (error || !expiresAt) return error ? documentError(error) : { error: "Couldn't make the link. Please try again." };
  const url = contractSignUrl(origin, token);
  const until = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(expiresAt));
  const owner = signer === "owner1" ? doc.details.owner1 : doc.details.owner2;
  const message = { url, title: doc.title, companyName: doc.details.company.name, ownerName: owner?.name ?? null, senderName: fullName, until };
  return { url, until, text: signLinkText(message), ...signLinkEmail(message) };
}

/** A download link for the signed copy, for 30 days. A newer link replaces older ones. */
export async function createCustomerCopyLink(documentId: string): Promise<{ error: string } | CustomerLink> {
  const me = await staff();
  if (!me || !isId(documentId)) return NOT_ALLOWED;
  const { companyId, fullName } = me.membership;
  const doc = await getCustomerDocument(companyId, documentId);
  if (!doc || doc.status !== "signed" || !doc.filePath) return GONE;
  const supabase = await createClient();
  const [zone, origin] = await Promise.all([companyTimeZone(companyId), requestOrigin()]);
  const { data: signed, error: urlError } = await supabase.storage.from(CONTRACT_BUCKET).createSignedUrl(doc.filePath, 30 * 86400 + 3600);
  if (urlError || !signed) return { error: "Couldn't make the link. Please try again." };
  const { token, hash } = newLinkToken();
  const { data: expiresAt, error } = await supabase.rpc("create_customer_copy_link", {
    p_document_id: doc.id,
    p_token_hash: hash,
    p_pdf_url: signed.signedUrl,
  });
  if (error || !expiresAt) return error ? documentError(error) : { error: "Couldn't make the link. Please try again." };
  const url = contractCopyUrl(origin, token);
  const until = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: zone }).format(new Date(expiresAt));
  const message = { url, title: doc.title, companyName: doc.details.company.name, ownerName: doc.details.owner1.name, senderName: fullName, until };
  return { url, until, text: "", ...copyLinkEmail(message) };
}
