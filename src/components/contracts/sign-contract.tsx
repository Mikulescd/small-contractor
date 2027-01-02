"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { signDocumentAsRep, signDocumentForCompany, signDocumentInPerson } from "@/app/(app)/jobs/document-actions";
import { signContractByLink } from "@/app/sign/contract/actions";
import { PdfPages } from "@/components/agreements/pdf-pages";
import { SignaturePad } from "@/components/agreements/signature-pad";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatDate, type DateFormat } from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";
import {
  CONTRACT_SIGNER_LABELS,
  fieldKind,
  fieldSigner,
  initialsOf,
  type ContractField,
  type ContractSigner,
} from "@/lib/contracts/fields";
import { boxLabel, nextEmptyBox, ownerBoxes, type OwnerBox } from "@/lib/contracts/owner-boxes";
import { cn } from "@/lib/utils";

import { MarkPanel } from "./mark-panel";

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

type OwnerMode = Extract<SignMode, { kind: "in_person" | "link" }>;

const boxStyle = (f: ContractField) => ({ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` });

/** Someone else's signature or initials box: an outline saying whose it is. */
function Placeholder({ f, hasOwner2, active }: { f: ContractField; hasOwner2: boolean; active: boolean }) {
  const whose = fieldSigner(f);
  const kind = fieldKind(f);
  if (!whose || (kind !== "signature" && kind !== "initials")) return null;
  if (whose === "owner2" && !hasOwner2) return null;
  return (
    <div
      aria-hidden
      className={cn(
        "absolute flex items-center justify-center overflow-hidden rounded-sm border border-dashed text-[9px] leading-none font-medium",
        COLORS[whose],
        active && "animate-pulse border-2",
      )}
      style={boxStyle(f)}
    >
      {kind === "initials" ? "Initials" : `${CONTRACT_SIGNER_LABELS[whose]} signs here`}
    </div>
  );
}

/** Text the signer's own boxes show while they sign, such as today's date. */
function TextBox({ f, text }: { f: ContractField; text: string }) {
  return (
    <div
      className="absolute flex items-center overflow-hidden px-px leading-none whitespace-nowrap text-black"
      style={{ ...boxStyle(f), fontSize: `min(${f.h * 75}cqh, 1.96cqw)` }}
    >
      {text}
    </div>
  );
}

/** The filled contract, with the signing form for whoever's turn it is. */
export function SignContract(props: Props) {
  const { mode } = props;
  if (mode && (mode.kind === "in_person" || mode.kind === "link")) return <OwnerSign {...props} mode={mode} />;
  return <OneSignature {...props} />;
}

/**
 * An owner (the customer) signs each of their boxes on its own: tap a box, or Next for the first
 * empty one from the top, and sign in the panel. Nothing is saved until Finish and sign.
 */
function OwnerSign({ pdfUrl, pages, fields, mode, defaultName, hasOwner2, today }: Props & { mode: OwnerMode }) {
  const router = useRouter();
  const signer = mode.signer;
  const boxes = useMemo(() => ownerBoxes(fields, signer), [fields, signer]);
  const [name, setName] = useState(defaultName);
  const [marks, setMarks] = useState<Record<string, { image: string; placedAt: string }>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  // Only when the contract has no signature box for this owner.
  const [standalone, setStandalone] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const next = nextEmptyBox(boxes, marks);
  const signedCount = boxes.filter((b) => marks[b.field.id]).length;
  const openIndex = boxes.findIndex((b) => b.field.id === openId);
  const open = openIndex >= 0 ? boxes[openIndex]! : null;
  const signatureBox = boxes.find((b) => b.kind === "signature");
  const initialsBox = boxes.find((b) => b.kind === "initials");
  const label = (b: OwnerBox) => boxLabel(b, boxes.indexOf(b) + 1, boxes.length);

  function openBox(b: OwnerBox) {
    // Near the top, so the box shows above the signing panel.
    document.getElementById(`box-${b.field.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    setError(null);
    setOpenId(b.field.id);
  }

  function apply(image: string) {
    if (!open) return;
    const id = open.field.id;
    setMarks((m) => ({ ...m, [id]: { image, placedAt: new Date().toISOString() } }));
    setOpenId(null);
    requestAnimationFrame(() => document.getElementById(`box-${id}`)?.focus({ preventScroll: true }));
  }

  function finish() {
    setError(null);
    if (next) return setError("Sign every box that's yours first. Tap Next to go to the next one.");
    const signature = signatureBox ? marks[signatureBox.field.id]?.image : standalone;
    if (!signature) return setError("Sign in the signature box first.");
    if (!name.trim()) return setError("Type your printed name at the top.");
    if (!consent) return setError("Check the box to agree to sign electronically.");
    startTransition(async () => {
      const input = {
        name,
        signature,
        initials: initialsBox ? marks[initialsBox.field.id]?.image : undefined,
        consent: true as const,
        marks: boxes.map((b) => ({ field: b.field.id, image: marks[b.field.id]!.image, placedAt: marks[b.field.id]!.placedAt })),
      };
      const result =
        mode.kind === "link"
          ? await signContractByLink(mode.token, input)
          : await signDocumentInPerson(mode.documentId, mode.signer, input);
      if (result?.error) return setError(result.error);
      if (mode.kind === "link") {
        setDone("Thank you. Your signature is saved, and you'll get a copy once everyone has signed.");
      } else {
        setDone("Signed.");
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-4">
      {!done ? (
        <section aria-labelledby="sign-heading" className="grid gap-3 rounded-xl border p-4">
          <h2 id="sign-heading" className="text-lg font-semibold">
            Sign as {CONTRACT_SIGNER_LABELS[signer]}
          </h2>
          {mode.kind === "in_person" ? (
            <p className="text-sm text-muted-foreground">Hand the phone to {defaultName || "the owner"} to read and sign.</p>
          ) : null}
          <p className="text-sm">
            {boxes.length
              ? "Read the contract, then tap each box marked for you to sign it, or tap Next to go to the next one."
              : "Read the contract, then sign below."}
          </p>
          <FormField id="signName" label="Printed name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          {!signatureBox ? (
            <div className="grid gap-2">
              <Label>Signature</Label>
              <SignaturePad label="Signature box. Sign with your finger." onChange={setStandalone} />
            </div>
          ) : null}
        </section>
      ) : null}

      <PdfPages
        url={pdfUrl}
        pages={pages}
        overlay={(page) =>
          fields
            .filter((f) => f.page === page)
            .map((f) => {
              const whose = fieldSigner(f);
              const kind = fieldKind(f);
              if (whose === signer && !done) {
                if (kind === "date") return <TextBox key={f.id} f={f} text={formatDate(today, f.format as DateFormat | undefined)} />;
                const b = boxes.find((x) => x.field.id === f.id);
                if (b) {
                  const mark = marks[f.id];
                  return (
                    <button
                      key={f.id}
                      id={`box-${f.id}`}
                      type="button"
                      aria-label={`${label(b)}${mark ? ", signed. Tap to sign again" : ""}`}
                      onClick={() => openBox(b)}
                      className={cn(
                        "absolute flex scroll-mt-24 items-center justify-center overflow-visible rounded-sm text-[9px] leading-none font-medium",
                        "after:absolute after:-inset-3 after:content-[''] focus-visible:outline-2 focus-visible:outline-primary",
                        mark ? "border border-transparent hover:border-emerald-600" : cn("border-2 border-dashed", COLORS[signer]),
                        !mark && next?.field.id === f.id && "ring-2 ring-primary ring-offset-1",
                      )}
                      style={boxStyle(f)}
                    >
                      {mark ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn on this page
                        <img src={mark.image} alt="" className="size-full object-contain" />
                      ) : b.kind === "initials" ? (
                        "Initial"
                      ) : (
                        "Sign here"
                      )}
                    </button>
                  );
                }
              }
              return <Placeholder key={f.id} f={f} hasOwner2={hasOwner2} active={false} />;
            })
        }
      />

      {done ? (
        <p role="status" className="rounded-xl border border-primary/40 bg-primary/10 p-4 font-medium">
          {done}
        </p>
      ) : (
        <div
          className={cn(
            "sticky z-30 grid gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur",
            mode.kind === "in_person" ? "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-2" : "bottom-[calc(0.5rem+env(safe-area-inset-bottom))]",
          )}
        >
          {boxes.length ? (
            <p aria-live="polite" className="text-sm font-medium">
              {signedCount} of {boxes.length} boxes signed
            </p>
          ) : null}
          {next ? (
            <Button type="button" size="touch" onClick={() => openBox(next)}>
              {`Next: ${next.kind === "initials" ? "initials" : "signature"} on page ${next.field.page + 1}`}
            </Button>
          ) : (
            <>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  I&apos;ve read this contract. I agree to sign it electronically, and that my electronic signatures and
                  initials count the same as handwritten ones.
                </span>
              </label>
              <Button type="button" size="touch" disabled={pending} onClick={finish}>
                {pending ? "Signing…" : "Finish and sign"}
              </Button>
            </>
          )}
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        </div>
      )}

      <MarkPanel
        key={openId ?? "closed"}
        box={open ? { kind: open.kind, label: label(open) } : null}
        typedDefault={open?.kind === "initials" ? initialsOf(name.trim() || null) : name.trim()}
        onApply={apply}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}

/** The rep or the company signer signs once, and it goes in every box that's theirs. */
function OneSignature({ pdfUrl, pages, fields, mode, defaultName, hasOwner2, today }: Props) {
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
        mode.kind === "rep"
          ? await signDocumentAsRep(mode.documentId, input)
          : mode.kind === "company"
            ? await signDocumentForCompany(mode.documentId, input)
            : { error: "Refresh the page to sign." };
      if (result?.error) return setError(result.error);
      setDone(mode.kind === "company" ? "Signed. The finished contract is saved." : "Signed.");
      router.refresh();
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
              if (whose && whose === signer && !done) {
                // Their one signature and initials show in every box that's theirs before they confirm.
                const shown = own(f);
                if (shown && "image" in shown) {
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn on this page
                  return <img key={f.id} src={shown.image} alt="" className="absolute object-contain" style={boxStyle(f)} />;
                }
                if (shown && "text" in shown) return <TextBox key={f.id} f={f} text={shown.text} />;
              }
              return <Placeholder key={f.id} f={f} hasOwner2={hasOwner2} active={whose === signer && !done} />;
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
