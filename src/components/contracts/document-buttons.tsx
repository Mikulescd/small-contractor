"use client";

import { FilePlusIcon, MailIcon, MessageSquareIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  cancelCustomerDocument,
  createCustomerCopyLink,
  createCustomerDocument,
  createOwnerSignLink,
  type CustomerLink,
} from "@/app/(app)/jobs/document-actions";
import { CopyButton } from "@/components/copy-button";
import { FormMessage } from "@/components/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { mailtoHref } from "@/lib/contracts/links";
import { groupSmsHref } from "@/lib/schedule/texts";

const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/** Makes the job's customer document and opens it. */
export function CreateDocumentButton({ jobId, label = "Create contract document" }: { jobId: string; label?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-2">
      <Button
        type="button"
        size="touch"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await createCustomerDocument(jobId);
            if ("error" in result) setError(result.error);
            else router.push(`/jobs/${jobId}/documents/${result.id}`);
          });
        }}
      >
        <FilePlusIcon aria-hidden />
        {pending ? "Filling in the contract…" : label}
      </Button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}

/** Cancels a document being signed; with `remake`, makes a new one from the job's current details. */
export function CancelDocumentButton({ jobId, documentId, remake }: { jobId: string; documentId: string; remake?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-2">
      <Button
        type="button"
        variant={remake ? "default" : "outline"}
        size="touch"
        disabled={pending}
        onClick={() => {
          const question = remake
            ? "Cancel this document and make a new one with the job's current details? Signatures on this one won't carry over."
            : "Cancel this document? Signing links stop working, and signatures on it won't carry over.";
          if (!window.confirm(question)) return;
          setError(null);
          startTransition(async () => {
            const cancelled = await cancelCustomerDocument(documentId);
            if (cancelled?.error) return setError(cancelled.error);
            if (!remake) return router.refresh();
            const result = await createCustomerDocument(jobId);
            if ("error" in result) setError(result.error);
            else router.push(`/jobs/${jobId}/documents/${result.id}`);
          });
        }}
      >
        {pending ? "Working…" : remake ? "Cancel and make a new one" : "Cancel document"}
      </Button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}

/** Text link / Email link for an owner to sign without signing in. */
export function OwnerLinkButtons(p: {
  documentId: string;
  signer: "owner1" | "owner2";
  label: string;
  name: string;
  phone: string | null;
  email: string | null;
}) {
  const [method, setMethod] = useState<"text" | "email" | null>(null);
  const [link, setLink] = useState<CustomerLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function make(next: "text" | "email") {
    if (link && !window.confirm("Make a new link? The link you made before stops working.")) return;
    setError(null);
    startTransition(async () => {
      const result = await createOwnerSignLink(p.documentId, p.signer, next);
      if ("error" in result) setError(result.error);
      else {
        setMethod(next);
        setLink(result);
      }
    });
  }

  const sms = link && p.phone ? groupSmsHref([p.phone], link.text, isApple()) : null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => make("text")} aria-label={`Text link to ${p.label}`}>
        <MessageSquareIcon aria-hidden />
        Text link
      </Button>
      <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => make("email")} aria-label={`Email link to ${p.label}`}>
        <MailIcon aria-hidden />
        Email link
      </Button>
      {error ? (
        <div className="col-span-2">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      ) : null}
      {link && method ? (
        <section aria-label={`Signing link for ${p.label}`} className="col-span-2 grid gap-3 rounded-lg border bg-background p-3 text-sm">
          <p>
            Signing link for {p.name}. It works until {link.until}. A newer link turns this one off.
          </p>
          {method === "text" ? (
            <>
              <textarea readOnly aria-label="Message" rows={4} value={link.text} className="w-full rounded-md border p-2 text-base" />
              <div className="grid grid-cols-2 gap-2">
                {sms ? (
                  <a href={sms} className={buttonVariants({ size: "touch" })}>
                    Open texting app
                  </a>
                ) : null}
                <CopyButton text={link.text} label="Copy message" />
              </div>
              {!p.phone ? <p className="text-muted-foreground">No phone number for {p.name}. Copy the message instead.</p> : null}
            </>
          ) : (
            <>
              <textarea readOnly aria-label="Message" rows={8} value={link.body} className="w-full rounded-md border p-2 text-base" />
              <div className="grid grid-cols-2 gap-2">
                <a href={mailtoHref(p.email ? [p.email] : [], link.subject, link.body)} className={buttonVariants({ size: "touch" })}>
                  Open email app
                </a>
                <CopyButton text={link.body} label="Copy message" />
              </div>
            </>
          )}
          <Button type="button" variant="ghost" size="touch" onClick={() => setLink(null)}>
            Done
          </Button>
        </section>
      ) : null}
    </div>
  );
}

/** Opens the sender's email app with a 30-day download link for the signed copy. */
export function CustomerCopyButton({ documentId, emails }: { documentId: string; emails: string[] }) {
  const [link, setLink] = useState<CustomerLink | null>(null);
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
          if (link && !window.confirm("Make a new link? The link you made before stops working.")) return;
          setError(null);
          startTransition(async () => {
            const result = await createCustomerCopyLink(documentId);
            if ("error" in result) setError(result.error);
            else setLink(result);
          });
        }}
      >
        <MailIcon aria-hidden />
        {link ? "Make a new download link" : "Email the customer a copy"}
      </Button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      {link ? (
        <section aria-label="Download link for the customer" className="grid gap-3 rounded-lg border p-3 text-sm">
          <p>The download link works until {link.until}. You can make a new one any time.</p>
          <div className="grid grid-cols-2 gap-2">
            <a href={mailtoHref(emails, link.subject, link.body)} className={buttonVariants({ size: "touch" })}>
              Open email app
            </a>
            <CopyButton text={link.url} label="Copy link" />
          </div>
        </section>
      ) : null}
    </div>
  );
}
