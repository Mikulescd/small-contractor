"use client";

import { FileUpIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { assignRepTier, attachSignedAgreement, cancelAgreement } from "@/app/(app)/agreements/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/agreements/fields";
import { AGREEMENT_BUCKET, isPdf, MAX_AGREEMENT_BYTES, signedPathFor } from "@/lib/agreements/files";
import type { AgreementStatus } from "@/lib/agreements/queries";
import { STATUS_LABELS } from "@/lib/agreements/status";
import type { SalesTier } from "@/lib/sales/queries";
import { tierLabel } from "@/lib/sales/rates";
import { createClient } from "@/lib/supabase/client";

export function CancelAgreementButton({ agreementId }: { agreementId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-2">
      <Button
        type="button"
        variant="outline"
        size="touch"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Cancel this agreement? The rep keeps their current tier.")) return;
          setError(null);
          startTransition(async () => {
            const result = await cancelAgreement(agreementId);
            if (result?.error) setError(result.error);
            else router.refresh();
          });
        }}
      >
        Cancel agreement
      </Button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}

export type RepAgreement = {
  id: string;
  title: string;
  status: AgreementStatus;
  effectiveDate: string;
  tierName: string | null;
  source: "app" | "upload";
  createdAt: string;
};

type Props = {
  companyId: string;
  userId: string;
  name: string;
  /** This rep's agreements, newest first. */
  agreements: RepAgreement[];
  /** The agreement's name, or null when the company has no ready template. */
  agreementName: string | null;
  tiers: SalesTier[];
  tierId: string | null;
  today: string;
};

/** A sales rep's agreement status on the Team page, for people who manage sales. */
export function AgreementPanel({ companyId, userId, name, agreements, agreementName, tiers, tierId, today }: Props) {
  const [mode, setMode] = useState<"send" | "attach" | null>(null);
  const [sendTier, setSendTier] = useState(tierId ?? tiers[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = pending || status !== null;

  const open = agreements.find((a) => a.status === "waiting_rep" || a.status === "waiting_owner");
  const latest = agreements.find((a) => a.status === "signed" || a.status === "declined");
  const past = agreements.filter((a) => a !== open);

  function send() {
    setError(null);
    startTransition(async () => {
      const result = await assignRepTier(userId, sendTier, date, true);
      if ("error" in result) setError(result.error);
      else if ("needsDate" in result) setError("Choose the effective date.");
      else {
        setMode(null);
        setNotice(`Sent to ${name} to sign.`);
      }
    });
  }

  async function attach(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError(null);
    if (!isPdf(file)) return setError("Choose a PDF file.");
    if (file.size > MAX_AGREEMENT_BYTES) return setError("That PDF is larger than 15 MB. Try a smaller copy.");
    if (!date) return setError("Choose the effective date first.");
    setStatus("Uploading…");
    try {
      const path = signedPathFor(companyId, crypto.randomUUID(), crypto.randomUUID());
      const { error: uploadError } = await createClient()
        .storage.from(AGREEMENT_BUCKET)
        .upload(path, file, { contentType: "application/pdf", upsert: false });
      if (uploadError) throw uploadError;
      const result = await attachSignedAgreement(userId, date, agreementName ?? "Independent Contractor Agreement", path);
      if (result?.error) setError(result.error);
      else {
        setMode(null);
        setNotice(`${name} is marked signed. The copy is saved.`);
      }
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setStatus(null);
    }
  }

  let summary: React.ReactNode;
  if (open) {
    summary = (
      <>
        {open.status === "waiting_rep" ? `Waiting for ${name} to sign` : "Waiting for an owner to sign"}
        {open.tierName ? ` (${open.tierName})` : ""}
      </>
    );
  } else if (latest?.status === "signed") {
    summary = `Signed, effective ${formatDate(latest.effectiveDate)}`;
  } else if (latest?.status === "declined") {
    summary = "Declined";
  } else if (!tierId) {
    summary = "Needs a tier";
  } else {
    summary = "No agreement on file";
  }

  return (
    <section aria-label={`Agreement for ${name}`} className="grid gap-2 rounded-lg bg-muted/50 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm">
          <span className="font-medium">{agreementName ?? "Agreement"}:</span> {summary}
        </p>
        {open ? (
          <Link href={`/agreements/${open.id}`} className="text-sm font-medium underline underline-offset-4">
            Open
          </Link>
        ) : null}
      </div>

      {mode === "send" ? (
        <div className="grid gap-3">
          <SelectField id="sendTier" label="Tier" value={sendTier} onChange={(e) => setSendTier(e.target.value)}>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {tierLabel(t)}
              </option>
            ))}
          </SelectField>
          <FormField id="sendDate" label="Effective date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="touch" disabled={busy || !sendTier || !date} onClick={send}>
              {pending ? "Sending…" : "Send agreement"}
            </Button>
            <Button type="button" variant="outline" size="touch" disabled={busy} onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : mode === "attach" ? (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            For an agreement signed on paper or elsewhere. Their tier doesn&apos;t change.
          </p>
          <FormField id="attachDate" label="Effective date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <label className={buttonVariants({ size: "touch" })}>
              <FileUpIcon aria-hidden />
              {status ?? "Choose PDF"}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                disabled={busy}
                onChange={(e) => void attach(e.currentTarget)}
              />
            </label>
            <Button type="button" variant="outline" size="touch" disabled={busy} onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {agreementName && !open && tiers.length > 0 ? (
            <Button type="button" variant="outline" size="touch" onClick={() => setMode("send")}>
              New agreement…
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="touch" onClick={() => setMode("attach")}>
            Attach signed copy
          </Button>
        </div>
      )}

      {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}

      {past.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer py-2 font-medium">Past agreements ({past.length})</summary>
          <ul className="grid gap-1">
            {past.map((a) => (
              <li key={a.id}>
                <Link href={`/agreements/${a.id}`} className="underline underline-offset-4">
                  {STATUS_LABELS[a.status]}
                  {a.source === "upload" ? " (attached copy)" : ""}, effective {formatDate(a.effectiveDate)}
                  {a.tierName ? `, ${a.tierName}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
