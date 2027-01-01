/**
 * What a job still needs before a customer contract can be made from it. Everything is filled in
 * on the job first; only signatures, initials and their dates come later.
 */

export type ReadyFix = "job" | "contract" | "contact" | "company" | "team";

export type Missing = { key: string; label: string; fix: ReadyFix };

export type ReadyInput = {
  customer: { name: string | null; phone: string | null; email: string | null };
  hasAddress: boolean;
  isInsurance: boolean;
  insurance: { carrier: string | null; claimNumber: string | null; deductibleCents: number | null };
  /** The job's sales rep, or null if none. */
  rep: { name: string | null; phone: string | null; email: string | null } | null;
  contract: { deductibleTiming: string | null; estimatedStart: string | null; estimatedCompletion: string | null } | null;
  scopeCount: number;
  company: { address: string | null; phone: string | null; licenseNumber: string | null; warrantyUrl: string | null };
  /** Customer contracts set up for this kind of job and ready to use. */
  contractCount: number;
};

/** The missing pieces, in the order they'd be fixed. Empty means ready. */
export function missingForContract(v: ReadyInput): Missing[] {
  const out: Missing[] = [];
  const need = (ok: unknown, key: string, label: string, fix: ReadyFix) => {
    if (!ok) out.push({ key, label, fix });
  };

  need(v.customer.name, "customerName", "Add the customer's name", "contact");
  need(v.customer.phone, "customerPhone", "Add the customer's phone", "contact");
  need(v.customer.email, "customerEmail", "Add the customer's email", "contact");
  need(v.hasAddress, "address", "Choose the job's address", "job");
  if (v.isInsurance) {
    need(v.insurance.carrier, "carrier", "Add the insurance company", "job");
    need(v.insurance.claimNumber, "claimNumber", "Add the claim #", "job");
    need(v.insurance.deductibleCents !== null, "deductible", "Add the deductible", "job");
    need(v.contract?.deductibleTiming, "deductibleTiming", "Choose when the deductible is paid", "contract");
  }
  need(v.rep, "rep", "Choose the sales rep", "job");
  if (v.rep) {
    need(v.rep.name, "repName", "Add the sales rep's name", "team");
    need(v.rep.phone, "repPhone", "Add the sales rep's phone", "team");
    need(v.rep.email, "repEmail", "The sales rep needs an email on the Team page", "team");
  }
  need(v.scopeCount > 0, "scope", "Pick the scope of work", "contract");
  need(v.contract?.estimatedStart, "estimatedStart", "Add the estimated start date", "contract");
  need(v.contract?.estimatedCompletion, "estimatedCompletion", "Add the estimated completion date", "contract");
  need(v.company.address, "companyAddress", "Add the company address in Settings", "company");
  need(v.company.phone, "companyPhone", "Add the company phone in Settings", "company");
  need(v.company.licenseNumber, "license", "Add the license number in Settings", "company");
  need(v.company.warrantyUrl, "warrantyUrl", "Add the warranty web address in Settings", "company");
  need(
    v.contractCount > 0,
    "contractTemplate",
    `Set up a customer contract for ${v.isInsurance ? "insurance" : "retail"} jobs in Sales settings`,
    "company",
  );
  return out;
}

/** Deductible plus upgrades; null when neither is known. */
export function outOfPocketCents(deductibleCents: number | null, upgradesCents: number | null): number | null {
  if (deductibleCents === null && upgradesCents === null) return null;
  return (deductibleCents ?? 0) + (upgradesCents ?? 0);
}

export const DEDUCTIBLE_TIMINGS = ["signing", "commencement"] as const;
export type DeductibleTiming = (typeof DEDUCTIBLE_TIMINGS)[number];
export const DEDUCTIBLE_TIMING_LABELS: Record<DeductibleTiming, string> = {
  signing: "On signing",
  commencement: "On commencement",
};
