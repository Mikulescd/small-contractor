"use client";

import { ExternalLinkIcon, FileUpIcon } from "lucide-react";
import { useState } from "react";

import { saveWarrantyFile, saveWarrantySlug } from "@/app/(app)/settings/company-actions";
import { CopyButton } from "@/components/copy-button";
import { FormField, FormMessage } from "@/components/form-field";
import { LocalTime } from "@/components/local-time";
import { Button, buttonVariants } from "@/components/ui/button";
import { newFileId } from "@/lib/files/rules";
import { MAX_WARRANTY_BYTES, WARRANTY_BUCKET, warrantyPageUrl, warrantyPathFor } from "@/lib/files/warranty";
import { createClient } from "@/lib/supabase/client";

type Version = { id: string; createdAt: string; url: string | null };
type Props = {
  companyId: string;
  /** This site's address, for showing the page's full address. */
  origin: string;
  slug: string | null;
  /** A starting address when none is chosen yet. */
  suggestedSlug: string;
  versions: Version[];
};

/** Company profile: the warranty PDF and the public page that shows it. */
export function CompanyWarranty({ companyId, origin, slug, suggestedSlug, versions }: Props) {
  const [address, setAddress] = useState(slug ?? suggestedSlug);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [current, ...earlier] = versions;
  const pageUrl = slug && current ? warrantyPageUrl(origin, slug) : null;

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const result = await saveWarrantySlug(address);
      setMessage(result?.error ? { tone: "error", text: result.error } : { tone: "success", text: "Page address saved." });
    } finally {
      setSaving(false);
    }
  }

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setMessage(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setMessage({ tone: "error", text: "Upload the warranty as a PDF." });
      return;
    }
    if (file.size > MAX_WARRANTY_BYTES) {
      setMessage({ tone: "error", text: "That PDF is over 20 MB. Save a smaller copy and try again." });
      return;
    }
    setStatus("Uploading…");
    try {
      const path = warrantyPathFor(companyId, newFileId());
      const { error } = await createClient()
        .storage.from(WARRANTY_BUCKET)
        .upload(path, file, { contentType: "application/pdf", upsert: false });
      if (error) throw error;
      const result = await saveWarrantyFile(path);
      setMessage(result?.error ? { tone: "error", text: result.error } : { tone: "success", text: "Warranty uploaded." });
    } catch {
      setMessage({ tone: "error", text: "Upload failed. Check your connection and try again." });
    } finally {
      setStatus(null);
    }
  }

  return (
    <section aria-labelledby="warranty-heading" className="grid gap-4 border-t pt-4">
      <div className="grid gap-1">
        <h3 id="warranty-heading" className="font-semibold">
          Warranty page
        </h3>
        <p className="text-sm text-muted-foreground">
          A page anyone with the link can open, showing your warranty PDF. Replacing the PDF keeps the same address.
        </p>
      </div>

      <form onSubmit={saveAddress} noValidate aria-label="Warranty page address" className="grid gap-2">
        <FormField
          id="warrantySlug"
          label="Page address"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={address}
          onChange={(e) => setAddress(e.target.value.toLowerCase())}
        />
        {/* The full address, while it's being chosen; once the page is on, it's shown below. */}
        {!pageUrl || address.trim() !== slug ? (
          <p className="text-sm break-all text-muted-foreground">{warrantyPageUrl(origin, address.trim() || "…")}</p>
        ) : null}
        <Button type="submit" size="touch" variant="outline" disabled={saving || address.trim() === slug}>
          {saving ? "Saving…" : "Save page address"}
        </Button>
      </form>

      <div className="grid gap-2">
        {current ? (
          <p className="text-sm">
            Current warranty uploaded <LocalTime iso={current.createdAt} format="date" />
            {current.url ? (
              <>
                {" · "}
                <a href={current.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  Open PDF
                </a>
              </>
            ) : null}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No warranty uploaded yet.</p>
        )}
        <label className="relative flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-background px-3 font-medium hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50">
          <FileUpIcon className="size-5" aria-hidden />
          {current ? "Replace warranty PDF" : "Upload warranty PDF"}
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={status !== null}
            className="sr-only"
            onChange={(e) => upload(e.currentTarget)}
          />
        </label>
        {status ? (
          <p role="status" className="text-sm text-muted-foreground">
            {status}
          </p>
        ) : null}
      </div>

      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}

      {pageUrl ? (
        <div className="grid gap-2 rounded-lg border p-3">
          <p className="text-sm font-medium">Your warranty page</p>
          <p className="text-sm break-all">{pageUrl}</p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "touch" })}
            >
              <ExternalLinkIcon aria-hidden />
              Open page
            </a>
            <CopyButton text={pageUrl} label="Copy link" />
          </div>
        </div>
      ) : current || slug ? (
        <p className="text-sm text-muted-foreground">
          {current ? "Save a page address to turn the page on." : "Upload the warranty PDF to turn the page on."}
        </p>
      ) : null}

      {earlier.length ? (
        <details className="grid gap-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Earlier versions ({earlier.length})</summary>
          <ul className="grid gap-1 text-sm" aria-label="Earlier warranty versions">
            {earlier.map((v) => (
              <li key={v.id} className="flex min-h-11 items-center gap-2">
                <LocalTime iso={v.createdAt} format="date" />
                {v.url ? (
                  <a href={v.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    Open PDF
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
