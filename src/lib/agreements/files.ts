/** Where agreement PDFs live in Storage (private bucket; see migration 0027). */
export const AGREEMENT_BUCKET = "agreements";
export const MAX_AGREEMENT_BYTES = 15 * 1024 * 1024;

export function templatePathFor(companyId: string, fileId: string): string {
  return `${companyId}/templates/${fileId}.pdf`;
}

/** A signed copy. `folder` is the agreement's id, or a new id for a copy attached by an owner. */
export function signedPathFor(companyId: string, folder: string, fileId: string): string {
  return `${companyId}/agreements/${folder}/${fileId}.pdf`;
}

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}
