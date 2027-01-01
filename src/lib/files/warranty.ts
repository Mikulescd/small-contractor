/** Warranty PDF and page address rules, shared by the browser and the server. Match migration 0032. */

export const WARRANTY_BUCKET = "warranties";
export const MAX_WARRANTY_BYTES = 20 * 1024 * 1024;
/** Storage links saved for the public page last this long; a new upload makes a new one. */
export const WARRANTY_LINK_SECONDS = 10 * 365 * 24 * 60 * 60;

export function warrantyPathFor(companyId: string, id: string) {
  return `${companyId}/${id}.pdf`;
}

/** True only for a PDF in this company's own folder. */
export function isWarrantyPath(path: string, companyId: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return folder === companyId && rest.length === 0 && /^[0-9a-f-]{36}\.pdf$/.test(file ?? "");
}

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$/;

/** 3–50 lowercase letters, numbers and single dashes, not starting or ending with a dash. */
export function isWarrantySlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !slug.includes("--");
}

/** "Goff's Consulting, LLC" → "goffs-consulting-llc": a starting suggestion for the address. */
export function suggestWarrantySlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return slug.length >= 3 ? slug : "";
}

export function warrantyPageUrl(origin: string, slug: string): string {
  return `${origin}/warranty/${slug}`;
}
