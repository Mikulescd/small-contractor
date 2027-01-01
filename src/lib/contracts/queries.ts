import "server-only";

import { warrantyPageUrl } from "@/lib/files/warranty";
import { requestOrigin } from "@/lib/request-origin";
import type { ScopeAnswer } from "@/lib/scope/items";
import { createClient } from "@/lib/supabase/server";

export type JobContract = {
  owner2Name: string | null;
  owner2Phone: string | null;
  owner2Email: string | null;
  deductibleTiming: string | null;
  notes: string | null;
  exclusions: string | null;
  estimatedStart: string | null;
  estimatedCompletion: string | null;
};

/** A job's contract details (null until first saved) and its picked scope items. */
export async function getJobContract(companyId: string, jobId: string): Promise<{ contract: JobContract | null; scope: ScopeAnswer[] }> {
  const supabase = await createClient();
  const [contract, scope] = await Promise.all([
    supabase
      .from("job_contracts")
      .select("owner2_name, owner2_phone, owner2_email, deductible_timing, notes, exclusions, estimated_start, estimated_completion")
      .eq("company_id", companyId)
      .eq("job_id", jobId)
      .maybeSingle(),
    supabase.from("job_scope").select("item_id, choice, amount, detail").eq("company_id", companyId).eq("job_id", jobId),
  ]);
  if (contract.error) throw new Error(`Could not load contract details: ${contract.error.message}`);
  if (scope.error) throw new Error(`Could not load the scope: ${scope.error.message}`);
  const c = contract.data;
  return {
    contract: c && {
      owner2Name: c.owner2_name,
      owner2Phone: c.owner2_phone,
      owner2Email: c.owner2_email,
      deductibleTiming: c.deductible_timing,
      notes: c.notes,
      exclusions: c.exclusions,
      estimatedStart: c.estimated_start,
      estimatedCompletion: c.estimated_completion,
    },
    scope: scope.data.map((s) => ({
      itemId: s.item_id,
      choice: s.choice,
      amount: s.amount === null ? null : Number(s.amount),
      detail: s.detail,
    })),
  };
}

/** The company details a contract prints (Company profile). */
export async function getCompanyDocDetails(companyId: string) {
  const supabase = await createClient();
  const [{ data, error }, warranty] = await Promise.all([
    supabase
      .from("companies")
      .select("name, legal_name, phone, email, address, license_number, warranty_url, warranty_slug")
      .eq("id", companyId)
      .single(),
    supabase.from("company_warranties").select("id").eq("company_id", companyId).limit(1),
  ]);
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  // A typed address wins; otherwise the company's own warranty page, once it has an address and a PDF.
  const page = data.warranty_slug && warranty.data?.length ? warrantyPageUrl(await requestOrigin(), data.warranty_slug) : null;
  return {
    /** The legal name, or the everyday name when none is set. */
    legalName: data.legal_name ?? data.name,
    phone: data.phone,
    email: data.email,
    address: data.address,
    licenseNumber: data.license_number,
    warrantyUrl: data.warranty_url ?? page,
  };
}
