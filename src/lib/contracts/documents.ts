import "server-only";

import type { PageSize } from "@/lib/agreements/stamp";
import { formatAddress } from "@/lib/contacts/format";
import { listScopeItems } from "@/lib/scope/queries";
import { createClient } from "@/lib/supabase/server";

import { contractFieldsSchema, type ContractField, type ContractSigner, type ContractValues } from "./fields";
import { appliesToJob } from "./files";
import { getCompanyDocDetails, getJobContract } from "./queries";
import { missingForContract, outOfPocketCents, type Missing } from "./ready";
import { listContractTemplates, type ContractTemplate } from "./templates";

export type JobContractData = {
  jobTitle: string;
  values: ContractValues;
  missing: Missing[];
  /** The ready customer contracts for this kind of job, in order. */
  templates: ContractTemplate[];
};

/**
 * Everything a customer document is made from: the job's details as the contract prints them, what's
 * still missing, and which contracts it gets. Null if the user can't see the job.
 */
export async function jobContractData(companyId: string, jobId: string): Promise<JobContractData | null> {
  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("jobs")
    .select(
      "title, is_insurance, insurance_carrier, claim_number, policy_number, date_of_loss, deductible_cents, owner_user_id, " +
        "job_values(estimated_value_cents, upgrades_cents), contacts(display_name, phone, email), properties(street, city, state, zip)",
    )
    .eq("company_id", companyId)
    .eq("id", jobId)
    .maybeSingle<{
      title: string;
      is_insurance: boolean;
      insurance_carrier: string | null;
      claim_number: string | null;
      policy_number: string | null;
      date_of_loss: string | null;
      deductible_cents: number | null;
      owner_user_id: string | null;
      job_values: { estimated_value_cents: number | null; upgrades_cents: number | null }[] | { estimated_value_cents: number | null; upgrades_cents: number | null } | null;
      contacts: { display_name: string | null; phone: string | null; email: string | null } | null;
      properties: { street: string; city: string | null; state: string | null; zip: string | null } | null;
    }>();
  if (error) throw new Error(`Could not load the job: ${error.message}`);
  if (!job) return null;

  const [{ contract, scope }, items, company, templates, rep] = await Promise.all([
    getJobContract(companyId, jobId),
    listScopeItems(companyId),
    getCompanyDocDetails(companyId),
    listContractTemplates(companyId),
    job.owner_user_id
      ? supabase.from("memberships").select("full_name, phone, email").eq("company_id", companyId).eq("user_id", job.owner_user_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const value = Array.isArray(job.job_values) ? job.job_values[0] : job.job_values;
  const upgradesCents = value?.upgrades_cents ?? null;
  const deductibleCents = job.is_insurance ? job.deductible_cents : null;
  const picked = scope.filter((a) => items.some((i) => i.id === a.itemId));
  const usedItems = items.filter((i) => picked.some((a) => a.itemId === i.id));
  const forJob = templates.filter((t) => t.ready && appliesToJob(t.appliesTo, job.is_insurance));
  const repRow = rep.data;

  const values: ContractValues = {
    owner1: { name: job.contacts?.display_name ?? null, phone: job.contacts?.phone ?? null, email: job.contacts?.email ?? null },
    owner2: contract?.owner2Name ? { name: contract.owner2Name, phone: contract.owner2Phone, email: contract.owner2Email } : null,
    propertyAddress: job.properties ? formatAddress(job.properties) || null : null,
    jobTitle: job.title,
    insuranceCompany: job.is_insurance ? job.insurance_carrier : null,
    claimNumber: job.is_insurance ? job.claim_number : null,
    policyNumber: job.is_insurance ? job.policy_number : null,
    dateOfLoss: job.is_insurance ? job.date_of_loss : null,
    estimatedStart: contract?.estimatedStart ?? null,
    estimatedCompletion: contract?.estimatedCompletion ?? null,
    notes: contract?.notes ?? null,
    exclusions: contract?.exclusions ?? null,
    contractPriceCents: value?.estimated_value_cents ?? null,
    deductibleCents,
    deductibleTiming: job.is_insurance ? (contract?.deductibleTiming ?? null) : null,
    upgradesCents,
    outOfPocketCents: job.is_insurance ? outOfPocketCents(deductibleCents, upgradesCents) : upgradesCents,
    company: {
      name: company.legalName,
      address: company.address,
      phone: company.phone,
      email: company.email,
      license: company.licenseNumber,
      warrantyUrl: company.warrantyUrl,
    },
    rep: { name: repRow?.full_name ?? null, phone: repRow?.phone ?? null, email: repRow?.email ?? null },
    companySigner: { name: null, title: null },
    signedOn: {},
    contractDate: null,
    cancelBy: null,
    scope: picked,
    items: usedItems,
  };

  const missing = missingForContract({
    customer: values.owner1,
    hasAddress: Boolean(job.properties),
    isInsurance: job.is_insurance,
    insurance: { carrier: job.insurance_carrier, claimNumber: job.claim_number, deductibleCents: job.deductible_cents },
    rep: job.owner_user_id ? values.rep : null,
    contract,
    scopeCount: picked.length,
    company,
    contractCount: forJob.length,
  });
  return { jobTitle: job.title, values, missing, templates: forJob };
}

export type DocumentStatus = "signing" | "signed" | "cancelled";

export type DocumentSignature = {
  signer: ContractSigner;
  userId: string | null;
  name: string;
  title: string | null;
  method: "in_person" | "app" | "text" | "email";
  signedAt: string;
  ip: string | null;
  device: string | null;
};

export type CustomerDocumentSummary = {
  id: string;
  title: string;
  status: DocumentStatus;
  hasOwner2: boolean;
  repUserId: string;
  signatures: DocumentSignature[];
  createdAt: string;
  signedAt: string | null;
  cancelledAt: string | null;
};

export type CustomerDocument = CustomerDocumentSummary & {
  jobId: string;
  details: ContractValues;
  pages: PageSize[];
  fields: ContractField[];
  filledPath: string;
  filledSha256: string;
  filePath: string | null;
  fileSha256: string | null;
  contractDate: string | null;
  cancelBy: string | null;
  parts: { name: string; templateSha256: string }[];
};

const SIGNATURE_COLUMNS = "signer, user_id, name, title, method, signed_at, ip, device";

type SignatureRow = {
  signer: string;
  user_id: string | null;
  name: string;
  title: string | null;
  method: string;
  signed_at: string;
  ip: string | null;
  device: string | null;
};

const toSignature = (s: SignatureRow): DocumentSignature => ({
  signer: s.signer as ContractSigner,
  userId: s.user_id,
  name: s.name,
  title: s.title,
  method: s.method as DocumentSignature["method"],
  signedAt: s.signed_at,
  ip: s.ip,
  device: s.device,
});

/** A job's customer documents, newest first. */
export async function listJobDocuments(companyId: string, jobId: string): Promise<CustomerDocumentSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_documents")
    .select(`id, title, status, has_owner2, rep_user_id, created_at, signed_at, cancelled_at, customer_document_signatures(${SIGNATURE_COLUMNS})`)
    .eq("company_id", companyId)
    .eq("job_id", jobId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load the job's documents: ${error.message}`);
  return data.map((d) => ({
    id: d.id,
    title: d.title,
    status: d.status as DocumentStatus,
    hasOwner2: d.has_owner2,
    repUserId: d.rep_user_id,
    signatures: d.customer_document_signatures.map(toSignature),
    createdAt: d.created_at,
    signedAt: d.signed_at,
    cancelledAt: d.cancelled_at,
  }));
}

export async function getCustomerDocument(companyId: string, id: string): Promise<CustomerDocument | null> {
  const supabase = await createClient();
  const { data: d, error } = await supabase
    .from("customer_documents")
    .select(
      `id, job_id, title, status, has_owner2, rep_user_id, details, pages, fields, filled_path, filled_sha256, file_path, file_sha256, ` +
        `contract_date, cancel_by, created_at, signed_at, cancelled_at, customer_document_signatures(${SIGNATURE_COLUMNS}), ` +
        `customer_document_parts(position, name, template_sha256)`,
    )
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle<{
      id: string;
      job_id: string;
      title: string;
      status: string;
      has_owner2: boolean;
      rep_user_id: string;
      details: unknown;
      pages: unknown;
      fields: unknown;
      filled_path: string;
      filled_sha256: string;
      file_path: string | null;
      file_sha256: string | null;
      contract_date: string | null;
      cancel_by: string | null;
      created_at: string;
      signed_at: string | null;
      cancelled_at: string | null;
      customer_document_signatures: SignatureRow[];
      customer_document_parts: { position: number; name: string; template_sha256: string }[];
    }>();
  if (error) throw new Error(`Could not load the document: ${error.message}`);
  if (!d) return null;
  const fields = contractFieldsSchema.safeParse(d.fields);
  return {
    id: d.id,
    jobId: d.job_id,
    title: d.title,
    status: d.status as DocumentStatus,
    hasOwner2: d.has_owner2,
    repUserId: d.rep_user_id,
    signatures: d.customer_document_signatures.map(toSignature),
    createdAt: d.created_at,
    signedAt: d.signed_at,
    cancelledAt: d.cancelled_at,
    details: d.details as ContractValues,
    pages: d.pages as PageSize[],
    fields: fields.success ? fields.data : [],
    filledPath: d.filled_path,
    filledSha256: d.filled_sha256,
    filePath: d.file_path,
    fileSha256: d.file_sha256,
    contractDate: d.contract_date,
    cancelBy: d.cancel_by,
    parts: [...d.customer_document_parts]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({ name: p.name, templateSha256: p.template_sha256 })),
  };
}

/** The signatures and initials images, for stamping the finished PDF (staff only, through RLS). */
export async function documentSignatureImages(companyId: string, documentId: string) {
  const supabase = await createClient();
  const [{ data, error }, { data: rows, error: marksError }] = await Promise.all([
    supabase
      .from("customer_document_signatures")
      .select("signer, signature, initials")
      .eq("company_id", companyId)
      .eq("document_id", documentId),
    supabase
      .from("customer_document_marks")
      .select("signer, field_id, kind, image, placed_at")
      .eq("company_id", companyId)
      .eq("document_id", documentId)
      .order("placed_at"),
  ]);
  if (error || marksError) throw new Error(`Could not load the signatures: ${(error ?? marksError)?.message}`);
  // Each owner box's own picture (documents signed before 0036 have none and use the one picture).
  const marks: Record<string, string> = {};
  const placed = rows.map((m) => {
    marks[m.field_id] = m.image;
    return { signer: m.signer as ContractSigner, field: m.field_id, kind: m.kind as "signature" | "initials", placedAt: m.placed_at };
  });
  const signatures: Partial<Record<ContractSigner, string>> = {};
  const initials: Partial<Record<ContractSigner, string>> = {};
  for (const s of data) {
    signatures[s.signer as ContractSigner] = s.signature;
    if (s.initials) initials[s.signer as ContractSigner] = s.initials;
  }
  return { signatures, initials, marks, placed };
}
