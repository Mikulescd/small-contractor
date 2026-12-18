"use client";

import { ImagePlusIcon } from "lucide-react";
import { useState } from "react";

import { removeCompanyLogo, saveCompanyLogo } from "@/app/(app)/settings/company-actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { LOGO_BUCKET, logoPathFor, MAX_LOGO_BYTES } from "@/lib/files/logo";
import { resizeImage } from "@/lib/files/resize";
import { contentTypeOf, fileKindOf, newFileId } from "@/lib/files/rules";
import { createClient } from "@/lib/supabase/client";

const LOGO_MAX_SIDE = 800;

/** Preview plus upload/replace/remove. The file goes straight from the browser to Storage. */
export function CompanyLogo({ companyId, url }: { companyId: string; url: string | null }) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = status !== null;

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // allow picking the same file again
    if (!file) return;
    setError(null);
    const type = contentTypeOf(file.name, file.type);
    if (fileKindOf(type) !== "photo") {
      setError("Use a PNG, JPG or WebP picture for the logo.");
      return;
    }
    setStatus("Uploading…");
    try {
      // PNG keeps a see-through background; photos of a logo are fine as JPEG.
      const output = type === "image/png" || type === "image/webp" ? "image/png" : "image/jpeg";
      const body = await resizeImage(file, LOGO_MAX_SIDE, 0.9, output);
      if (!body) {
        setError("That picture couldn't be opened. Try a PNG or JPG.");
        return;
      }
      if (body.size > MAX_LOGO_BYTES) {
        setError("That picture is too large. Try a smaller one.");
        return;
      }
      const bucket = createClient().storage.from(LOGO_BUCKET);
      const path = logoPathFor(companyId, newFileId(), output);
      const { error: uploadError } = await bucket.upload(path, body, { contentType: output, upsert: false });
      if (uploadError) throw uploadError;
      const result = await saveCompanyLogo(path);
      if (result?.error) {
        await bucket.remove([path]);
        setError(result.error);
      }
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  async function remove() {
    if (!window.confirm("Remove the company logo?")) return;
    setError(null);
    setStatus("Removing…");
    try {
      const result = await removeCompanyLogo();
      if (result?.error) setError(result.error);
    } catch {
      setError("Couldn't remove the logo. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  return (
    <section aria-label="Logo" className="grid gap-3">
      <h3 className="text-sm font-medium">Logo</h3>
      <div className="flex h-32 items-center justify-center rounded-lg border bg-white p-3">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={url} alt="Company logo" className="max-h-full max-w-full object-contain" />
        ) : (
          <p className="text-sm text-neutral-500">No logo yet</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="relative flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50">
          <ImagePlusIcon className="size-5" aria-hidden />
          {url ? "Replace logo" : "Add logo"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            className="sr-only"
            onChange={(e) => upload(e.currentTarget)}
          />
        </label>
        {url ? (
          <Button type="button" variant="outline" size="touch" onClick={remove} disabled={busy}>
            Remove logo
          </Button>
        ) : null}
      </div>
      {status ? (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </section>
  );
}
