"use client";

import { ArrowDownIcon, ArrowUpIcon, FileUpIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  createContractTemplate,
  moveContractTemplate,
  removeContractTemplate,
  saveContractTemplate,
} from "@/app/(app)/settings/contract-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { isPdf } from "@/lib/agreements/files";
import {
  APPLIES_TO,
  APPLIES_TO_LABELS,
  CONTRACT_BUCKET,
  contractTemplatePathFor,
  MAX_CONTRACT_BYTES,
  type AppliesTo,
} from "@/lib/contracts/files";
import { createClient } from "@/lib/supabase/client";

export type ContractTemplateSummary = {
  id: string;
  name: string;
  appliesTo: AppliesTo;
  pageCount: number;
  boxCount: number;
  ready: boolean;
  used: boolean;
};

/** The company's customer contract PDFs: upload, name, which jobs, order, boxes, remove. */
export function ContractTemplates({ companyId, templates }: { companyId: string; templates: ContractTemplateSummary[] }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError(null);
    if (!isPdf(file)) return setError("Choose a PDF file.");
    if (file.size > MAX_CONTRACT_BYTES) return setError("That PDF is larger than 15 MB. Try a smaller copy.");
    setStatus("Uploading…");
    try {
      const path = contractTemplatePathFor(companyId, crypto.randomUUID());
      const { error: uploadError } = await createClient()
        .storage.from(CONTRACT_BUCKET)
        .upload(path, file, { contentType: "application/pdf", upsert: false });
      if (uploadError) throw uploadError;
      setStatus("Checking the PDF…");
      const result = await createContractTemplate(path, file.name);
      if ("error" in result) setError(result.error);
      else router.push(`/settings/contracts/${result.id}`);
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  return (
    <div className="grid gap-3">
      {templates.length ? (
        <ol className="grid gap-3" aria-label="Customer contracts">
          {templates.map((t, i) => (
            <ContractTemplateCard key={t.id} template={t} first={i === 0} last={i === templates.length - 1} />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          No customer contracts yet. Upload each one as a PDF, then check the boxes the app suggests for the job&apos;s
          details and the signatures. Its wording never changes.
        </p>
      )}
      <label className={buttonVariants({ variant: templates.length ? "outline" : "default", size: "touch" })}>
        <FileUpIcon aria-hidden />
        {status ?? (templates.length ? "Upload another contract" : "Upload contract PDF")}
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Contract PDF"
          disabled={status !== null}
          onChange={(e) => void upload(e.currentTarget)}
        />
      </label>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}

function ContractTemplateCard({ template: t, first, last }: { template: ContractTemplateSummary; first: boolean; last: boolean }) {
  const [name, setName] = useState(t.name);
  const [appliesTo, setAppliesTo] = useState<AppliesTo>(t.appliesTo);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = name !== t.name || appliesTo !== t.appliesTo;

  function run(action: () => Promise<{ error: string } | undefined>, success?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setMessage({ tone: "error", text: result.error });
      else if (success) setMessage({ tone: "success", text: success });
    });
  }

  function remove() {
    const question = t.used
      ? `Stop using “${t.name}”? Documents already made keep it.`
      : `Remove “${t.name}” and its PDF?`;
    if (window.confirm(question)) run(() => removeContractTemplate(t.id));
  }

  return (
    <li className="grid gap-3 rounded-xl border p-4" aria-label={t.name}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">
          {t.pageCount} {t.pageCount === 1 ? "page" : "pages"}, {t.boxCount} {t.boxCount === 1 ? "box" : "boxes"}.{" "}
          {t.ready ? (
            <span className="font-medium">Ready.</span>
          ) : (
            <span className="font-medium text-destructive">Add a box for Owner 1&apos;s signature before it can be used.</span>
          )}
        </p>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-12 px-0"
            aria-label={`Move ${t.name} up`}
            disabled={first || pending}
            onClick={() => run(() => moveContractTemplate(t.id, "up"))}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-12 px-0"
            aria-label={`Move ${t.name} down`}
            disabled={last || pending}
            onClick={() => run(() => moveContractTemplate(t.id, "down"))}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
        </div>
      </div>
      <FormField id={`contract-name-${t.id}`} label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <SelectField
        id={`contract-applies-${t.id}`}
        label="Used for"
        value={appliesTo}
        onChange={(e) => setAppliesTo(e.target.value as AppliesTo)}
      >
        {APPLIES_TO.map((a) => (
          <option key={a} value={a}>
            {APPLIES_TO_LABELS[a]}
          </option>
        ))}
      </SelectField>
      {changed ? (
        <Button type="button" size="touch" disabled={pending} onClick={() => run(() => saveContractTemplate(t.id, { name, appliesTo }), "Saved.")}>
          {pending ? "Saving…" : "Save"}
        </Button>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/settings/contracts/${t.id}`} className={buttonVariants({ variant: "outline", size: "touch" })}>
          {t.used ? "Edit boxes" : "Place boxes"}
        </Link>
        <Button type="button" variant="outline" size="touch" disabled={pending} onClick={remove}>
          Remove
        </Button>
      </div>
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
    </li>
  );
}
