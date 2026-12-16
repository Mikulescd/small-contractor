/** Rules shared by the browser uploader and the server actions for job photos & documents. */

export const FILE_BUCKET = "job-files";
export const MAX_FILE_BYTES = 25 * 1024 * 1024; // matches the bucket limit
export const MAX_FILES_PER_UPLOAD = 20;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"] as const;
export const DOCUMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
] as const;

/** For the document picker's accept attribute. */
export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv," + DOCUMENT_TYPES.join(",");

const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  gif: "image/gif",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
  csv: "text/csv",
};

export type FileKind = "photo" | "document";

export function extensionOf(fileName: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(fileName.trim());
  return match ? match[1].toLowerCase() : "";
}

/** Some phones send an empty type; fall back to the file extension. */
export function contentTypeOf(fileName: string, reportedType: string): string {
  const type = reportedType.trim().toLowerCase();
  if (type) return type;
  return TYPE_BY_EXTENSION[extensionOf(fileName)] ?? "";
}

export function fileKindOf(contentType: string): FileKind | null {
  if ((PHOTO_TYPES as readonly string[]).includes(contentType)) return "photo";
  if ((DOCUMENT_TYPES as readonly string[]).includes(contentType)) return "document";
  return null;
}

/** Why a file can't be uploaded, or null if it's fine. */
export function fileProblem(fileName: string, contentType: string, sizeBytes: number): string | null {
  if (!fileKindOf(contentType)) return `${fileName}: this file type isn't supported. Use photos, PDF, Word, Excel or text files.`;
  if (sizeBytes > MAX_FILE_BYTES) return `${fileName} is larger than 25 MB.`;
  if (sizeBytes === 0) return `${fileName} is empty.`;
  return null;
}

/** Storage layout: {company_id}/{job_id}/{id}.{ext}; photo thumbnails under thumbs/. */
export function storagePathFor(companyId: string, jobId: string, id: string, ext: string) {
  const safeExt = /^[a-z0-9]{1,8}$/.test(ext) ? ext : "bin";
  return `${companyId}/${jobId}/${id}.${safeExt}`;
}

export function thumbPathFor(companyId: string, jobId: string, id: string) {
  return `${companyId}/${jobId}/thumbs/${id}.jpg`;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH_RE = new RegExp(`^(${UUID})/(${UUID})/(?:thumbs/)?${UUID}\\.[a-z0-9]{1,8}$`);

/** True only for paths this app generates, inside this company's job folder. */
export function isPathForJob(path: string, companyId: string, jobId: string) {
  const m = PATH_RE.exec(path);
  return !!m && m[1] === companyId && m[2] === jobId;
}

/** Random v4 UUID. crypto.randomUUID needs HTTPS, which phones on a dev LAN don't have. */
export function newFileId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "Added 2 photos and 1 document" */
export function uploadSummary(photos: number, documents: number): string {
  const part = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const parts = [photos ? part(photos, "photo") : "", documents ? part(documents, "document") : ""].filter(Boolean);
  return `Added ${parts.join(" and ")}`;
}
