"use client";

import { FileUpIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { createTemplate, removeTemplate, renameTemplate, setLinkDays } from "@/app/(app)/settings/agreement-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { AGREEMENT_BUCKET, isPdf, MAX_AGREEMENT_BYTES, templatePathFor } from "@/lib/agreements/files";
import { createClient } from "@/lib/supabase/client";

type Summary = { id: string; name: string; pageCount: number; boxCount: number; ready: boolean; used: boolean };

/** The company's Independent Contractor Agreement template: upload, name, boxes, replace, remove. */
export function AgreementTemplate({ companyId, template }: { companyId: string; template: Summary | null }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState(template?.name ?? "");
  const [pending, startTransition] = useTransition();
  const busy = status !== null || pending;

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError(null);
    if (!isPdf(file)) return setError("Choose a PDF file.");
    if (file.size > MAX_AGREEMENT_BYTES) return setError("That PDF is larger than 15 MB. Try a smaller copy.");
    if (template?.used && !window.confirm("Agreements already sent keep the current version. Use the new PDF from now on?")) {
      return;
    }
    setStatus("Uploading…");
    try {
      const path = templatePathFor(companyId, crypto.randomUUID());
      const { error: uploadError } = await createClient()
        .storage.from(AGREEMENT_BUCKET)
        .upload(path, file, { contentType: "application/pdf", upsert: false });
      if (uploadError) throw uploadError;
      setStatus("Checking the PDF…");
      const result = await createTemplate(path);
      if ("error" in result) setError(result.error);
      else router.push(`/settings/agreements/${result.id}`);
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  function saveName() {
    if (!template) return;
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await renameTemplate(template.id, name);
      if (result?.error) setError(result.error);
      else setSaved(true);
    });
  }

  function remove() {
    if (!template) return;
    const question = template.used
      ? "Stop using this template? Agreements already sent keep it, and new reps won't be asked to sign until you upload another."
      : "Remove this template?";
    if (!window.confirm(question)) return;
    setError(null);
    startTransition(async () => {
      const result = await removeTemplate(template.id);
      if (result?.error) setError(result.error);
    });
  }

  const uploadButton = (label: string) => (
    <label className={buttonVariants({ variant: template ? "outline" : "default", size: "touch" })}>
      <FileUpIcon aria-hidden />
      {status ?? label}
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={busy}
        onChange={(e) => void upload(e.currentTarget)}
      />
    </label>
  );

  if (!template) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          Upload your agreement as a PDF, then place boxes for the signatures, dates and rate. Its wording never changes.
        </p>
        {uploadButton("Upload PDF")}
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm">
        {template.pageCount} {template.pageCount === 1 ? "page" : "pages"}, {template.boxCount}{" "}
        {template.boxCount === 1 ? "box" : "boxes"}.{" "}
        {template.ready ? (
          <span className="font-medium">Ready to send.</span>
        ) : (
          <span className="font-medium text-destructive">Add boxes for both signatures before it can be sent.</span>
        )}
      </p>
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <FormField
          id="agreementName"
          label="Name in the app"
          value={name}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
        />
        <Button type="button" variant="outline" size="touch" disabled={busy || name.trim() === template.name} onClick={saveName}>
          Save
        </Button>
      </div>
      {saved ? <FormMessage tone="success">Name saved.</FormMessage> : null}
      <Link href={`/settings/agreements/${template.id}`} className={buttonVariants({ size: "touch" })}>
        {template.used ? "View boxes" : "Place boxes"}
      </Link>
      <div className="grid grid-cols-2 gap-2">
        {uploadButton("New PDF")}
        <Button type="button" variant="outline" size="touch" disabled={busy} onClick={remove}>
          Remove
        </Button>
      </div>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}

/** How long signing links sent by text or email work. */
export function LinkDaysSelect({ days }: { days: number }) {
  const [value, setValue] = useState(days);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-2">
      <SelectField
        id="linkDays"
        label="Signing links stop working after"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = Number(e.target.value);
          const before = value;
          setValue(next);
          setError(null);
          startTransition(async () => {
            const result = await setLinkDays(next);
            if (result?.error) {
              setError(result.error);
              setValue(before);
            }
          });
        }}
      >
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <option key={d} value={d}>
            {d} {d === 1 ? "day" : "days"}
          </option>
        ))}
      </SelectField>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
