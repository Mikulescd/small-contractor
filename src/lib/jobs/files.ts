import "server-only";

import { requireMembership } from "@/lib/auth/session";
import { FILE_BUCKET } from "@/lib/files/rules";
import { createClient } from "@/lib/supabase/server";

/** Links to private files expire; an hour covers any normal visit to a job page. */
const LINK_SECONDS = 60 * 60;

export type JobPhoto = {
  id: string;
  url: string | null;
  thumbUrl: string | null;
  fileName: string | null;
  uploadedBy: string | null;
  createdAt: string;
};
export type JobDocument = JobPhoto & { sizeBytes: number | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listJobFiles(jobId: string) {
  if (!UUID_RE.test(jobId)) return { photos: [] as JobPhoto[], documents: [] as JobDocument[] }; // getJob shows Not found
  const { membership } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_files")
    .select("id, kind, storage_path, thumb_path, file_name, size_bytes, uploaded_by, created_at")
    .eq("company_id", membership.companyId)
    .eq("job_id", jobId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`Could not load files: ${error.message}`);
  if (!data.length) return { photos: [] as JobPhoto[], documents: [] as JobDocument[] };

  const paths = [...new Set(data.flatMap((f) => [f.storage_path, f.thumb_path]).filter((p): p is string => !!p))];
  const { data: signed } = await supabase.storage.from(FILE_BUCKET).createSignedUrls(paths, LINK_SECONDS);
  const urlFor = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));

  const photos: JobPhoto[] = [];
  const documents: JobDocument[] = [];
  for (const f of data) {
    const base = {
      id: f.id,
      url: urlFor.get(f.storage_path) ?? null,
      thumbUrl: (f.thumb_path && urlFor.get(f.thumb_path)) || urlFor.get(f.storage_path) || null,
      fileName: f.file_name,
      uploadedBy: f.uploaded_by,
      createdAt: f.created_at,
    };
    if (f.kind === "photo") photos.push(base);
    else documents.push({ ...base, sizeBytes: f.size_bytes });
  }
  return { photos, documents };
}
