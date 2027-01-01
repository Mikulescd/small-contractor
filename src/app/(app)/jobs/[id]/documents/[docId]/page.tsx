import { CheckCircle2Icon, CircleIcon, DownloadIcon } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { CancelDocumentButton, CustomerCopyButton, OwnerLinkButtons } from "@/components/contracts/document-buttons";
import { DocumentSigning, type SignMode } from "@/components/contracts/sign-contract";
import { LocalTime } from "@/components/local-time";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/agreements/fields";
import { requireMembership } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/auth/roles";
import { canonicalJson, nextSigner, signingOrder } from "@/lib/contracts/document-pdf";
import { getCustomerDocument, jobContractData } from "@/lib/contracts/documents";
import { CONTRACT_SIGNER_LABELS } from "@/lib/contracts/fields";
import { companyToday } from "@/lib/schedule/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Customer contract · ContractorCRM" };

const METHOD_LABELS = { in_person: "in person", app: "in the app", text: "by text link", email: "by email link" };

/** A customer document: who has signed, signing in order, links, and the signed copy. */
export default async function CustomerDocumentPage(props: PageProps<"/jobs/[id]/documents/[docId]">) {
  const { id, docId } = await props.params;
  const me = await requireMembership();
  const { companyId } = me.membership;
  if (!isStaffRole(me.membership.role)) redirect(`/jobs/${id}`);
  const doc = /^[0-9a-f-]{36}$/.test(docId) ? await getCustomerDocument(companyId, docId) : null;
  if (!doc || doc.jobId !== id) notFound();

  const supabase = await createClient();
  const [canSignCompany, today, fresh, mine] = await Promise.all([
    hasPermission(me.membership, "sign_contracts"),
    companyToday(companyId),
    doc.status === "signing" ? jobContractData(companyId, id) : Promise.resolve(null),
    supabase.from("memberships").select("job_title, full_name").eq("company_id", companyId).eq("user_id", me.id).maybeSingle(),
  ]);
  const signed = doc.signatures.map((s) => s.signer);
  const next = doc.status === "signing" ? nextSigner(doc.hasOwner2, signed) : null;
  const changed = fresh !== null && canonicalJson(fresh.values) !== canonicalJson(doc.details);
  const owners = (["owner1", "owner2"] as const).filter((s) => s === "owner1" || doc.hasOwner2);
  const ownerOf = (s: "owner1" | "owner2") => (s === "owner1" ? doc.details.owner1 : doc.details.owner2);

  const myName = mine.data?.full_name ?? me.membership.fullName ?? "";
  const mode: SignMode | null =
    next === "rep" && doc.repUserId === me.id
      ? { kind: "rep", documentId: doc.id }
      : next === "company" && canSignCompany
        ? { kind: "company", documentId: doc.id, title: mine.data?.job_title ?? null }
        : null;
  const ownerTurn = next === "owner1" || next === "owner2" ? { signer: next, name: ownerOf(next)?.name ?? "", documentId: doc.id } : null;
  const waitingOn =
    next === "rep" && !mode ? `the sales rep, ${doc.details.rep.name ?? ""}` : next === "company" && !mode ? "an owner, or someone allowed to sign for the company" : null;

  return (
    <>
      <PageHeader title={doc.title} back={{ href: `/jobs/${id}`, label: "Job" }} />
      <div className="grid gap-4 p-4 md:max-w-3xl md:p-8">
        <section aria-labelledby="signers-heading" className="grid gap-3 rounded-xl border p-4">
          <h2 id="signers-heading" className="font-semibold">
            {doc.status === "signed" ? "Signed by everyone" : doc.status === "cancelled" ? "Cancelled" : "Signing"}
          </h2>
          <ol className="grid gap-2 text-sm" aria-label="Signers">
            {signingOrder(doc.hasOwner2).map((s) => {
              const sig = doc.signatures.find((g) => g.signer === s);
              const who = s === "rep" ? doc.details.rep.name : s === "company" ? null : ownerOf(s)?.name;
              return (
                <li key={s} className="flex items-start gap-2">
                  {sig ? <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> : <CircleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
                  <span>
                    <span className="font-medium">{CONTRACT_SIGNER_LABELS[s]}</span>
                    {who ? `: ${who}` : ""}
                    {sig ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · signed{s === "company" ? ` by ${sig.name}` : ""} {METHOD_LABELS[sig.method]}, <LocalTime iso={sig.signedAt} format="date" />
                      </span>
                    ) : s === next ? (
                      <span className="text-muted-foreground"> · their turn</span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
          {doc.contractDate ? (
            <p className="text-sm">
              Contract date {formatDate(doc.contractDate)}. Last day to cancel: <span className="font-medium">{doc.cancelBy ? formatDate(doc.cancelBy) : "—"}</span>
            </p>
          ) : null}
          {waitingOn ? <p className="text-sm text-muted-foreground">Waiting for {waitingOn} to sign in ContractorCRM. They have a notice.</p> : null}
        </section>

        {changed ? (
          <section role="alert" className="grid gap-3 rounded-xl border border-destructive/50 bg-destructive/5 p-4">
            <p className="font-medium">Details changed since this document was made</p>
            <p className="text-sm">This document still shows the details from when it was made.</p>
            <CancelDocumentButton jobId={id} documentId={doc.id} remake />
          </section>
        ) : null}

        {doc.status === "signing" ? (
          <section aria-labelledby="links-heading" className="grid gap-3 rounded-xl border p-4">
            <h2 id="links-heading" className="font-semibold">
              Send owners a link to sign
            </h2>
            {owners
              .filter((s) => !signed.includes(s))
              .map((s) => {
                const o = ownerOf(s);
                return (
                  <div key={s} className="grid gap-2">
                    <p className="text-sm font-medium">
                      {CONTRACT_SIGNER_LABELS[s]}: {o?.name ?? "—"}
                    </p>
                    <OwnerLinkButtons documentId={doc.id} signer={s} label={CONTRACT_SIGNER_LABELS[s]} name={o?.name ?? CONTRACT_SIGNER_LABELS[s]} phone={o?.phone ?? null} email={o?.email ?? null} />
                  </div>
                );
              })}
            {owners.every((s) => signed.includes(s)) ? <p className="text-sm text-muted-foreground">The owners have signed.</p> : null}
          </section>
        ) : null}

        {doc.status === "signed" ? (
          <section aria-labelledby="copy-heading" className="grid gap-3 rounded-xl border p-4">
            <h2 id="copy-heading" className="font-semibold">
              Signed copy
            </h2>
            <a href={`/documents/${doc.id}/pdf?download=1`} className={buttonVariants({ size: "touch" })}>
              <DownloadIcon aria-hidden />
              Download signed PDF
            </a>
            <CustomerCopyButton
              documentId={doc.id}
              emails={[doc.details.owner1.email, doc.details.owner2?.email].filter((e): e is string => Boolean(e))}
            />
          </section>
        ) : null}

        {doc.status === "signed" ? (
          <a href={`/documents/${doc.id}/pdf`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "touch" })}>
            Open signed PDF
          </a>
        ) : (
        <DocumentSigning
          pdfUrl={`/documents/${doc.id}/pdf`}
          pages={doc.pages}
          fields={doc.status === "signing" ? doc.fields : []}
          hasOwner2={doc.hasOwner2}
          today={today}
          ownerTurn={ownerTurn}
          mode={mode}
          defaultName={myName}
        />
        )}

        {doc.status === "signing" && !changed ? <CancelDocumentButton jobId={id} documentId={doc.id} /> : null}
      </div>
    </>
  );
}
