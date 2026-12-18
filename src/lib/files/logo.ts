/** Company logo rules, shared by the browser uploader and the server actions. Match migration 0012. */

export const LOGO_BUCKET = "company-logos";
export const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export function logoPathFor(companyId: string, id: string, type: "image/png" | "image/jpeg") {
  return `${companyId}/${id}.${type === "image/png" ? "png" : "jpg"}`;
}

/** True only for a logo in this company's own folder. */
export function isLogoPath(path: string, companyId: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return folder === companyId && rest.length === 0 && /^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(file ?? "");
}
