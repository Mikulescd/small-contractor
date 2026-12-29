"use client";

import { FileUpIcon, MailIcon, MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  assignRepTier,
  attachSignedAgreement,
  cancelAgreement,
  createSigningLink,
  type SigningLink,
} from "@/app/(app)/agreements/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/agreements/fields";
import { AGREEMENT_BUCKET, isPdf, MAX_AGREEMENT_BYTES, signedPathFor } from "@/lib/agreements/files";
import type { LinkMethod } from "@/lib/agreements/links";
import type { AgreementStatus } from "@/lib/agreements/queries";
import { STATUS_LABELS } from "@/lib/agreements/status";
import type { SalesTier } from "@/lib/sales/queries";
import { tierLabel } from "@/lib/sales/rates";
import { groupSmsHref } from "@/lib/schedule/texts";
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
  /** The company's date it was signed by both (or attached, for a copy signed elsewhere); null unless signed. */
  signedDate: string | null;
  createdAt: string;
};

/** "Signed December 21, 2026, effective January 1, 2027", or "Copy attached …" for a copy signed elsewhere. */
function signedSummary(a: RepAgreement): string {
  const signed = a.signedDate
    ? `${a.source === "upload" ? "Copy attached" : "Signed"} ${formatDate(a.signedDate)}`
    : "Signed";
  return `${signed}, effective ${formatDate(a.effectiveDate)}`;
}

type Props = {
  companyId: string;
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  /** This rep's agreements, newest first. */
  agreements: RepAgreement[];
  /** The agreement's name, or null when the company has no ready template. */
  agreementName: string | null;
  tiers: SalesTier[];
  tierId: string | null;
  today: string;
};

/** A sales rep's agreement status on the Team page, for people who manage sales. */
export function AgreementPanel({ companyId, userId, name, phone, email, agreements, agreementName, tiers, tierId, today }: Props) {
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
    summary = signedSummary(latest);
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
          {open?.status === "waiting_rep" ? (
            <SigningLinkButtons agreementId={open.id} name={name} phone={phone} email={email} />
          ) : null}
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
                  {a.status === "signed" ? signedSummary(a) : `${STATUS_LABELS[a.status]}, effective ${formatDate(a.effectiveDate)}`}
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

const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/** Copies text, saying so on the button for a moment. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="touch"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setFailed(false);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setFailed(true);
        }
      }}
    >
      {copied ? "Copied" : failed ? "Select and copy it above" : label}
    </Button>
  );
}

/**
 * Text link / Email link: a link the rep can sign with, without signing in (migration 0028). Text
 * opens the phone's texting app with the message filled in; email gives a message to paste into
 * the sender's own email. The in-app notice still goes out too.
 */
function SigningLinkButtons({ agreementId, name, phone, email }: { agreementId: string; name: string; phone: string | null; email: string | null }) {
  const [method, setMethod] = useState<LinkMethod | null>(null);
  const [link, setLink] = useState<SigningLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function make(next: LinkMethod) {
    if (link && !window.confirm("Make a new link? The link you made before stops working.")) return;
    setError(null);
    startTransition(async () => {
      const result = await createSigningLink(agreementId, next);
      if ("error" in result) setError(result.error);
      else {
        setMethod(next);
        setLink(result);
      }
    });
  }

  const smsHref = link && phone ? groupSmsHref([phone], link.text, isApple()) : null;

  return (
    <>
      <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => make("text")}>
        <MessageSquareIcon aria-hidden />
        Text link
      </Button>
      <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => make("email")}>
        <MailIcon aria-hidden />
        Email link
      </Button>
      {error ? (
        <div className="col-span-2">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      ) : null}
      {link && method ? (
        <section
          aria-label={method === "text" ? "Text message" : "Email message"}
          className="col-span-2 grid gap-3 rounded-lg border bg-background p-3 text-sm"
        >
          <p>
            Signing link for {name}. It works until {link.until}. A newer link turns this one off. Whichever way {name} signs
            first counts.
          </p>
          {method === "text" ? (
            <>
              <textarea readOnly aria-label="Message" rows={5} value={link.text} className="w-full rounded-md border p-2 text-base" />
              <div className="grid grid-cols-2 gap-2">
                {smsHref ? (
                  <a href={smsHref} className={buttonVariants({ size: "touch" })}>
                    Open texting app
                  </a>
                ) : null}
                <CopyButton text={link.text} label="Copy message" />
              </div>
              {!phone ? <p className="text-muted-foreground">No phone number for {name}. Copy the message instead.</p> : null}
            </>
          ) : (
            <>
              <p>
                <span className="font-medium">To:</span> {email ?? "(no email on file)"}
              </p>
              <p>
                <span className="font-medium">Subject:</span> {link.subject}
              </p>
              <textarea readOnly aria-label="Message" rows={9} value={link.body} className="w-full rounded-md border p-2 text-base" />
              <div className="grid grid-cols-2 gap-2">
                <CopyButton text={link.subject} label="Copy subject" />
                <CopyButton text={link.body} label="Copy message" />
              </div>
              <p className="text-muted-foreground">Paste them into a new email from your own email account.</p>
            </>
          )}
          <Button type="button" variant="ghost" size="touch" onClick={() => setLink(null)}>
            Done
          </Button>
        </section>
      ) : null}
    </>
  );
}
