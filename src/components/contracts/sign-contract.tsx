"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { signDocumentAsRep, signDocumentForCompany, signDocumentInPerson } from "@/app/(app)/jobs/document-actions";
import { signContractByLink } from "@/app/sign/contract/actions";
import { PdfPages } from "@/components/agreements/pdf-pages";
import { SignaturePad } from "@/components/agreements/signature-pad";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatDate, type DateFormat } from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";
import { CONTRACT_SIGNER_LABELS, fieldKind, fieldSigner, type ContractField, type ContractSigner } from "@/lib/contracts/fields";
import { cn } from "@/lib/utils";

export type SignMode =
  | { kind: "in_person"; documentId: string; signer: "owner1" | "owner2" }
  | { kind: "rep"; documentId: string }
  | { kind: "company"; documentId: string; title: string | null }
  | { kind: "link"; token: string; signer: "owner1" | "owner2" };

type Props = {
  pdfUrl: string;
  pages: PageSize[];
  /** The boxes filled at signing. */
  fields: ContractField[];
  /** Who's signing now; null just shows the document. */
  mode: SignMode | null;
  defaultName: string;
  /** Without a second owner, their boxes stay hidden. */
  hasOwner2: boolean;
  /** Today for the company, shown in the signer's date boxes while signing. */
  today: string;
};

const COLORS: Record<ContractSigner, string> = {
  owner1: "border-emerald-600 bg-emerald-500/10 text-emerald-900",
  owner2: "border-teal-600 bg-teal-400/10 text-teal-900",
  rep: "border-blue-600 bg-blue-500/10 text-blue-900",
  company: "border-violet-600 bg-violet-500/10 text-violet-900",
};

const signerOf = (mode: SignMode): ContractSigner =>
  mode.kind === "rep" ? "rep" : mode.kind === "company" ? "company" : mode.signer;

/** The filled contract, with the signing form for whoever's turn it is. */
export function SignContract({ pdfUrl, pages, fields, mode, defaultName, hasOwner2, today }: Props) {
  const router = useRouter();
  const signer = mode ? signerOf(mode) : null;
  const [name, setName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [initials, setInitials] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const needsInitials = signer ? fields.some((f) => f.key === `${signer}_initials`) : false;
  const title = mode?.kind === "company" ? mode.title : null;

  function sign() {
    if (!mode) return;
    setError(null);
    if (!signature) return setError("Sign in the signature box first.");
    if (needsInitials && !initials) return setError("Add initials in the initials box first.");
    if (!consent) return setError("Check the box to agree to sign electronically.");
    startTransition(async () => {
      const input = { name, signature, initials: initials ?? undefined, consent: true as const };
      const result =
        mode.kind === "link"
          ? await signContractByLink(mode.token, input)
          : mode.kind === "in_person"
            ? await signDocumentInPerson(mode.documentId, mode.signer, input)
            : mode.kind === "rep"
              ? await signDocumentAsRep(mode.documentId, input)
              : await signDocumentForCompany(mode.documentId, input);
      if (result?.error) return setError(result.error);
      if (mode.kind === "link") {
        setDone("Thank you. Your signature is saved, and you'll get a copy once everyone has signed.");
      } else {
        setDone(mode.kind === "company" ? "Signed. The finished contract is saved." : "Signed.");
        router.refresh();
      }
    });
  }

  /** What the signer's own boxes show while they sign. */
  function own(f: ContractField) {
    const kind = fieldKind(f);
    if (kind === "signature") return signature ? { image: signature } : null;
    if (kind === "initials") return initials ? { image: initials } : null;
    if (kind === "date") return { text: formatDate(today, f.format as DateFormat | undefined) };
    if (f.key === "company_signer_name") return name ? { text: name } : null;
    if (f.key === "company_signer_title") return title ? { text: title } : null;
    return null;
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
              const whose = fieldSigner(f);
              const style = { left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` };
              const kind = fieldKind(f);
              if (whose && whose === signer && !done) {
                const shown = own(f);
                if (shown && "image" in shown) {
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn on this page
                  return <img key={f.id} src={shown.image} alt="" className="absolute object-contain" style={style} />;
                }
                if (shown && "text" in shown) {
                  return (
                    <div
                      key={f.id}
                      className="absolute flex items-center overflow-hidden px-px leading-none whitespace-nowrap text-black"
                      style={{ ...style, fontSize: `min(${f.h * 75}cqh, 1.96cqw)` }}
                    >
                      {shown.text}
                    </div>
                  );
                }
              }
              if (kind !== "signature" && kind !== "initials") return null;
              if (whose === "owner2" && !hasOwner2) return null;
              return whose ? (
                <div
                  key={f.id}
                  aria-hidden
                  className={cn(
                    "absolute flex items-center justify-center overflow-hidden rounded-sm border border-dashed text-[9px] leading-none font-medium",
                    COLORS[whose],
                    whose === signer && !done && "animate-pulse border-2",
                  )}
                  style={style}
                >
                  {kind === "initials" ? "Initials" : `${CONTRACT_SIGNER_LABELS[whose]} signs here`}
                </div>
              ) : null;
            })
        }
      />

      {done ? (
        <p role="status" className="rounded-xl border border-primary/40 bg-primary/10 p-4 font-medium">
          {done}
        </p>
      ) : null}

      {mode && signer && !done ? (
        <section aria-labelledby="sign-heading" className="grid gap-4 rounded-xl border p-4">
          <h2 id="sign-heading" className="text-lg font-semibold">
            {mode.kind === "company" ? "Sign for the company" : `Sign as ${CONTRACT_SIGNER_LABELS[signer]}`}
          </h2>
          {mode.kind === "in_person" ? (
            <p className="text-sm text-muted-foreground">Hand the phone to {defaultName || "the owner"} to read and sign.</p>
          ) : null}
          <FormField id="signName" label="Printed name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          {mode.kind === "company" ? (
            <p className="text-sm">
              <span className="text-muted-foreground">Job title beside the signature:</span> {title ?? "none on the Team page"}
            </p>
          ) : null}
          <div className="grid gap-2">
            <Label>Signature</Label>
            <SignaturePad
              label="Signature box. Sign with your finger."
              onChange={(next) => {
                setSignature(next);
                setError(null);
              }}
            />
          </div>
          {needsInitials ? (
            <div className="grid gap-2">
              <Label>Initials</Label>
              <div className="max-w-64">
                <SignaturePad
                  label="Initials box. Write your initials with your finger."
                  onChange={(next) => {
                    setInitials(next);
                    setError(null);
                  }}
                />
              </div>
              <p className="text-sm text-muted-foreground">They go in every initials box that&apos;s yours.</p>
            </div>
          ) : null}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              I&apos;ve read this contract. I agree to sign it electronically, and that my electronic signature and initials
              count the same as handwritten ones.
            </span>
          </label>
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          <Button type="button" size="touch" disabled={pending} onClick={sign}>
            {pending ? "Signing…" : "Sign"}
          </Button>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The document in the app. When it's an owner's turn, staff can hand the phone over to sign in
 * person; the rep and the company signer get their form straight away.
 */
export function DocumentSigning(
  p: Omit<Props, "mode" | "defaultName"> & {
    ownerTurn: { signer: "owner1" | "owner2"; name: string; documentId: string } | null;
    mode: SignMode | null;
    defaultName: string;
  },
) {
  const [inPerson, setInPerson] = useState(false);
  const mode: SignMode | null =
    p.ownerTurn && inPerson ? { kind: "in_person", documentId: p.ownerTurn.documentId, signer: p.ownerTurn.signer } : p.mode;
  return (
    <div className="grid gap-4">
      {p.ownerTurn && !inPerson ? (
        <Button type="button" size="touch" onClick={() => setInPerson(true)}>
          {`${p.ownerTurn.name || CONTRACT_SIGNER_LABELS[p.ownerTurn.signer]} signs now on this phone`}
        </Button>
      ) : null}
      <SignContract {...p} key={mode ? mode.kind : "view"} mode={mode} defaultName={p.ownerTurn && inPerson ? p.ownerTurn.name : p.defaultName} />
    </div>
  );
}
