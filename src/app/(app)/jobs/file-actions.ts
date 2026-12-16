"use server";

import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { FILE_BUCKET, fileKindOf, isPathForJob, uploadSummary } from "@/lib/files/rules";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { recordFilesSchema, type UploadedFile } from "@/lib/validation/files";

import type { ActionResult } from "./actions";

/**
 * Files go straight from the phone to Storage (storage policies check the path), then this
 * records them on the job and adds one timeline entry for the batch.
 */
export async function recordJobFiles(jobId: string, files: UploadedFile[]): Promise<ActionResult> {
  const me = await requireMembership();
  const companyId = me.membership.companyId;
  const parsed = recordFilesSchema.safeParse(files);
  if (!parsed.success) return { error: "Those files couldn't be saved." };

  const rows = [];
  for (const f of parsed.data) {
    const kind = fileKindOf(f.contentType);
    if (!kind || !isPathForJob(f.storagePath, companyId, jobId) || (f.thumbPath && !isPathForJob(f.thumbPath, companyId, jobId))) {
      return { error: "Those files couldn't be saved." };
    }
    rows.push({
      company_id: companyId,
      job_id: jobId,
      storage_path: f.storagePath,
      thumb_path: kind === "photo" ? f.thumbPath : null,
      kind,
      file_name: f.fileName,
      content_type: f.contentType,
      size_bytes: f.sizeBytes,
      uploaded_by: me.id,
    });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("job_files").insert(rows).select("id, kind");
  if (error || !data) return { error: "Couldn't save the files. Please try again." };

  const photos = data.filter((d) => d.kind === "photo").length;
  await supabase.from("job_activity").insert({
    company_id: companyId,
    job_id: jobId,
    kind: "upload",
    body: uploadSummary(photos, data.length - photos),
    data: { file_ids: data.map((d) => d.id) },
    user_id: me.id,
  });

  revalidateApp();
}

/** Staff can delete any file; others only what they uploaded (enforced by RLS too). */
export async function deleteJobFile(fileId: string): Promise<ActionResult> {
  const me = await requireMembership();
  const supabase = await createClient();
  const { data: file } = await supabase
    .from("job_files")
    .select("id, storage_path, thumb_path, uploaded_by")
    .eq("company_id", me.membership.companyId)
    .eq("id", fileId)
    .maybeSingle();
  if (!file) return { error: "That file is already gone." };
  if (!isStaffRole(me.membership.role) && file.uploaded_by !== me.id) {
    return { error: "You can only delete files you uploaded." };
  }

  const paths = [file.storage_path, file.thumb_path].filter((p): p is string => !!p);
  const { error: storageError } = await supabase.storage.from(FILE_BUCKET).remove(paths);
  if (storageError) return { error: "Couldn't delete. Please try again." };
  const { error } = await supabase.from("job_files").delete().eq("company_id", me.membership.companyId).eq("id", fileId);
  if (error) return { error: "Couldn't delete. Please try again." };

  revalidateApp();
}
