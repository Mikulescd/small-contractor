"use client";

import { useState, useTransition } from "react";

import { declineAgreement, signAgreement } from "@/app/(app)/agreements/actions";
import { declineByLink, signByLink } from "@/app/sign/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fieldText, SIGNER_LABELS, type FieldValues, type Signer, type TemplateField } from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";
import { cn } from "@/lib/utils";

import { boxColor } from "./field-editor";
import { PdfPages } from "./pdf-pages";
import { SignaturePad } from "./signature-pad";

type Props = {
  agreementId: string;
  /** Signing with a link (no sign-in) instead of in the app. */
  linkToken?: string;
  pdfUrl: string;
  pages: PageSize[];
  fields: TemplateField[];
  values: FieldValues;
  /** Signatures already given (the rep's, when an owner signs). */
  signatures: Partial<Record<Signer, string>>;
  /** Who's signing now; null just shows the document. */
  signer: Signer | null;
  /** Today for the company, shown in the "date signed" boxes while signing. */
  today: string;
  defaultName: string;
};

/** The agreement with its boxes filled in, and the signing form for whoever's turn it is. */
export function SignAgreement({ agreementId, linkToken, pdfUrl, pages, fields, values, signatures, signer, today, defaultName }: Props) {
  const [name, setName] = useState(defaultName);
  const [title, setTitle] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // What the boxes show right now, including what's being typed.
  const shown: FieldValues = signer
    ? { ...values, [signer]: { ...values[signer], name: name || null, date: today, ...(signer === "owner" ? { title: title || null } : {}) } }
    : values;
  const shownSignatures = signer && signature ? { ...signatures, [signer]: signature } : signatures;

  function sign() {
    setError(null);
    if (!signature) return setError("Sign in the box first.");
    if (!consent) return setError("Check the box to agree to sign electronically.");
    startTransition(async () => {
      const input = { signature, name, title: signer === "owner" ? title : undefined, consent: true as const };
      const result = linkToken ? await signByLink(linkToken, input) : await signAgreement(agreementId, input);
      if (result?.error) setError(result.error);
      else
        setDone(
          signer === "rep"
            ? "Signed. An owner will sign next, and you'll get a notice in ContractorCRM when it's done."
            : "Signed. The finished copy is saved.",
        );
    });
  }

  function decline() {
    if (!window.confirm("Decline this agreement? An owner will be told.")) return;
    setError(null);
    startTransition(async () => {
      const result = linkToken ? await declineByLink(linkToken, reason) : await declineAgreement(agreementId, reason);
      if (result?.error) setError(result.error);
      else setDone("Declined. An owner has been told.");
    });
  }

  return (
    <div className="grid gap-4">
      <PdfPages
        url={pdfUrl}
        pages={pages}
        overlay={(page) =>
          fields
            .filter((f) => f.page === page)
            .map((f) => {
              const style = { left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` };
              if (f.type === "signature") {
                const image = f.signer ? shownSignatures[f.signer] : undefined;
                return image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn on this page
                  <img key={f.id} src={image} alt={`${SIGNER_LABELS[f.signer!]} signature`} className="absolute object-contain" style={style} />
                ) : (
                  <div
                    key={f.id}
                    className={cn(
                      "absolute flex items-center justify-center rounded-sm border-2 border-dashed text-[10px] font-medium",
                      boxColor(f),
                      f.signer === signer && "animate-pulse",
                    )}
                    style={style}
                  >
                    {f.signer ? `${SIGNER_LABELS[f.signer]} signs here` : null}
                  </div>
                );
              }
              const text = fieldText(f, shown);
              return text ? (
                <div
                  key={f.id}
                  className="absolute flex items-center overflow-hidden px-px leading-none whitespace-nowrap text-black"
                  style={{ ...style, fontSize: `min(${f.h * 75}cqh, 1.96cqw)` }}
                >
                  {text}
                </div>
              ) : null;
            })
        }
      />

      {done ? <FormMessage tone="success">{done}</FormMessage> : null}

      {signer && !done ? (
        <section aria-labelledby="sign-heading" className="grid gap-4 rounded-xl border p-4">
          <h2 id="sign-heading" className="text-lg font-semibold">
            {signer === "rep" ? "Sign as the sales rep" : "Sign for the company"}
          </h2>
          <FormField id="signName" label="Your printed name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          {signer === "owner" ? (
            <FormField
              id="signTitle"
              label="Your title"
              placeholder="CEO"
              value={title}
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
            />
          ) : null}
          <div className="grid gap-2">
            <Label>Your signature</Label>
            <SignaturePad
              label="Signature box. Sign with your finger."
              onChange={(next) => {
                setSignature(next);
                setError(null);
              }}
            />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I&apos;ve read this agreement. I agree to sign it electronically, and that my electronic signature counts the
              same as my handwritten signature.
            </span>
          </label>
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          <Button type="button" size="touch" disabled={pending} onClick={sign}>
            {pending ? "Signing…" : "Sign"}
          </Button>
          {signer === "rep" ? (
            declining ? (
              <div className="grid gap-2 border-t pt-4">
                <FormField
                  id="declineReason"
                  label="Reason (optional)"
                  value={reason}
                  maxLength={500}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant="destructive" size="touch" disabled={pending} onClick={decline}>
                    Decline
                  </Button>
                  <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setDeclining(false)}>
                    Back
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="outline" size="touch" disabled={pending} onClick={() => setDeclining(true)}>
                Decline…
              </Button>
            )
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
