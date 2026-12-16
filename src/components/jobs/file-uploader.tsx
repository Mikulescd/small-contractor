"use client";

import { CameraIcon, FileTextIcon, ImagePlusIcon } from "lucide-react";
import { useId, useState } from "react";

import { recordJobFiles } from "@/app/(app)/jobs/file-actions";
import { FormMessage } from "@/components/form-field";
import {
  contentTypeOf,
  DOCUMENT_ACCEPT,
  extensionOf,
  FILE_BUCKET,
  fileKindOf,
  fileProblem,
  MAX_FILES_PER_UPLOAD,
  newFileId,
  storagePathFor,
  thumbPathFor,
} from "@/lib/files/rules";
import { resizeImage } from "@/lib/files/resize";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { UploadedFile } from "@/lib/validation/files";

const PHOTO_MAX_SIDE = 2000;
const THUMB_MAX_SIDE = 400;

const pickerClass =
  "relative flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50";

/** Camera / photo library / document pickers. Uploads go straight to Storage. */
export function FileUploader({ companyId, jobId }: { companyId: string; jobId: string }) {
  const id = useId();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = status !== null;

  async function upload(list: FileList | null, input: HTMLInputElement) {
    const files = Array.from(list ?? []);
    input.value = ""; // allow picking the same file again
    if (!files.length) return;
    setError(null);
    if (files.length > MAX_FILES_PER_UPLOAD) {
      setError(`Pick up to ${MAX_FILES_PER_UPLOAD} files at a time.`);
      return;
    }
    const problems = files.map((f) => fileProblem(f.name, contentTypeOf(f.name, f.type), f.size)).filter(Boolean);
    if (problems.length) {
      setError(problems.join(" "));
      return;
    }

    const supabase = createClient();
    const bucket = supabase.storage.from(FILE_BUCKET);
    const done: UploadedFile[] = [];
    const uploadedPaths: string[] = [];
    try {
      for (const [i, file] of files.entries()) {
        setStatus(`Uploading ${i + 1} of ${files.length}…`);
        const fileId = newFileId();
        let body: Blob = file;
        let contentType = contentTypeOf(file.name, file.type);
        let ext = extensionOf(file.name);
        let thumbPath: string | null = null;

        if (fileKindOf(contentType) === "photo" && contentType !== "image/gif") {
          const [main, thumb] = await Promise.all([
            resizeImage(file, PHOTO_MAX_SIDE, 0.85),
            resizeImage(file, THUMB_MAX_SIDE, 0.75),
          ]);
          if (main) {
            body = main;
            contentType = "image/jpeg";
            ext = "jpg";
          }
          if (thumb) {
            thumbPath = thumbPathFor(companyId, jobId, fileId);
            const { error: thumbError } = await bucket.upload(thumbPath, thumb, { contentType: "image/jpeg", upsert: false });
            if (thumbError) throw thumbError;
            uploadedPaths.push(thumbPath);
          }
        }

        const storagePath = storagePathFor(companyId, jobId, fileId, ext);
        const { error: uploadError } = await bucket.upload(storagePath, body, { contentType, upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(storagePath);
        done.push({ storagePath, thumbPath, fileName: file.name, contentType, sizeBytes: body.size });
      }

      setStatus("Saving…");
      const result = await recordJobFiles(jobId, done);
      if (result?.error) throw new Error(result.error);
    } catch {
      if (uploadedPaths.length) await bucket.remove(uploadedPaths);
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  const picker = (label: string, icon: React.ReactNode, inputProps: React.ComponentProps<"input">, className?: string) => (
    <label className={cn(pickerClass, className)}>
      {icon}
      {label}
      <input
        type="file"
        aria-label={label}
        disabled={busy}
        className="sr-only"
        onChange={(e) => upload(e.currentTarget.files, e.currentTarget)}
        {...inputProps}
      />
    </label>
  );

  return (
    <div className="grid gap-2" id={`uploader-${id}`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {picker(
          "Take photo",
          <CameraIcon className="size-5" aria-hidden />,
          { accept: "image/*", capture: "environment" },
          "col-span-2 border-primary bg-primary text-primary-foreground hover:bg-primary/90 sm:col-span-1",
        )}
        {picker("Add photos", <ImagePlusIcon className="size-5" aria-hidden />, { accept: "image/*", multiple: true })}
        {picker("Add document", <FileTextIcon className="size-5" aria-hidden />, { accept: DOCUMENT_ACCEPT, multiple: true })}
      </div>
      {status ? (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
