/** Where customer contract PDFs live in Storage (private bucket; see migration 0033). */
export const CONTRACT_BUCKET = "contracts";
export const MAX_CONTRACT_BYTES = 15 * 1024 * 1024;

export function contractTemplatePathFor(companyId: string, fileId: string): string {
  return `${companyId}/templates/${fileId}.pdf`;
}

/** Which jobs a contract template is used for. */
export const APPLIES_TO = ["all", "insurance", "retail"] as const;
export type AppliesTo = (typeof APPLIES_TO)[number];
export const APPLIES_TO_LABELS: Record<AppliesTo, string> = {
  all: "All jobs",
  insurance: "Insurance jobs",
  retail: "Retail jobs (not insurance)",
};

export function appliesToJob(appliesTo: AppliesTo, isInsurance: boolean): boolean {
  return appliesTo === "all" || (appliesTo === "insurance") === isInsurance;
}
