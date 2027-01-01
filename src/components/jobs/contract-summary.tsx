import { CheckCircle2Icon, PencilIcon } from "lucide-react";
import Link from "next/link";

import { ButtonLink } from "@/components/button-link";
import { CreateDocumentButton } from "@/components/contracts/document-buttons";
import { LocalTime } from "@/components/local-time";
import type { JobContract } from "@/lib/contracts/queries";
import { DEDUCTIBLE_TIMING_LABELS, outOfPocketCents, type DeductibleTiming, type Missing, type ReadyFix } from "@/lib/contracts/ready";
import { formatCents } from "@/lib/money";
import { answerSummary, SCOPE_SECTION_LABELS, SCOPE_SECTIONS, type ScopeAnswer, type ScopeItem } from "@/lib/scope/items";

type Props = {
  jobId: string;
  contactId: string | null;
  isInsurance: boolean;
  contract: JobContract | null;
  scope: ScopeAnswer[];
  items: ScopeItem[];
  deductibleCents: number | null;
  upgradesCents: number | null;
  /** Crew without the job value switch don't see amounts. */
  seesMoney: boolean;
  /** Staff: edit button and what's still needed. */
  canEdit: boolean;
  /** Owners and admins can fix company and team details themselves. */
  isAdmin: boolean;
  missing: Missing[];
  /** The customer contracts this job gets (staff only). */
  contractNames: string[];
  /** The job's customer documents, newest first (staff only). */
  documents: { id: string; title: string; status: string; createdAt: string }[];
};

/** The job's Contract details section: what's filled in and, for staff, what's still needed. */
export function ContractSummary(p: Props) {
  const byId = new Map(p.items.map((i) => [i.id, i]));
  const picked = p.scope.filter((a) => byId.has(a.itemId));
  const c = p.contract;
  const total = outOfPocketCents(p.deductibleCents, p.upgradesCents);

  return (
    <div className="grid grid-cols-1 gap-3">
      {p.canEdit ? <ReadyCheck {...p} /> : null}
      {p.canEdit ? <Documents {...p} /> : null}
      <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4">
        {p.canEdit ? (
          <Detail label="Customer contracts" wide>
            {p.contractNames.length ? p.contractNames.join(", ") : "None set up for this kind of job"}
          </Detail>
        ) : null}
        {c?.owner2Name ? (
          <Detail label="Second owner" wide>
            {[c.owner2Name, c.owner2Phone, c.owner2Email].filter(Boolean).join(" · ")}
          </Detail>
        ) : null}
        {p.isInsurance ? (
          <Detail label="Deductible is paid">
            {c?.deductibleTiming ? DEDUCTIBLE_TIMING_LABELS[c.deductibleTiming as DeductibleTiming] : "—"}
          </Detail>
        ) : null}
        {p.seesMoney ? <Detail label="Upgrades">{formatCents(p.upgradesCents) || "—"}</Detail> : null}
        {p.seesMoney && p.isInsurance ? <Detail label="Total out of pocket">{formatCents(total) || "—"}</Detail> : null}
        <Detail label="Estimated start">{c?.estimatedStart ? <LocalTime iso={`${c.estimatedStart}T12:00:00`} format="date" /> : "—"}</Detail>
        <Detail label="Estimated completion">
          {c?.estimatedCompletion ? <LocalTime iso={`${c.estimatedCompletion}T12:00:00`} format="date" /> : "—"}
        </Detail>
        {SCOPE_SECTIONS.map((section) => {
          const rows = picked.filter((a) => byId.get(a.itemId)!.section === section);
          if (!rows.length) return null;
          return (
            <Detail key={section} label={`Scope: ${SCOPE_SECTION_LABELS[section]}`} wide>
              <ul className="grid gap-1 font-normal">
                {rows.map((a) => {
                  const item = byId.get(a.itemId)!;
                  const summary = answerSummary(item, a);
                  return (
                    <li key={a.itemId}>
                      <span className="font-medium">{item.name}</span>
                      {summary ? `: ${summary}` : ""}
                    </li>
                  );
                })}
              </ul>
            </Detail>
          );
        })}
        {picked.length === 0 ? <Detail label="Scope" wide>None picked yet</Detail> : null}
        {c?.notes ? (
          <Detail label="Notes and upgrades" wide>
            <span className="font-normal whitespace-pre-wrap">{c.notes}</span>
          </Detail>
        ) : null}
        {c?.exclusions ? (
          <Detail label="Exclusions" wide>
            <span className="font-normal whitespace-pre-wrap">{c.exclusions}</span>
          </Detail>
        ) : null}
      </dl>
      {p.canEdit ? (
        <ButtonLink variant="outline" size="touch" href={`/jobs/${p.jobId}/contract`}>
          <PencilIcon aria-hidden />
          Edit contract details
        </ButtonLink>
      ) : null}
    </div>
  );
}

const DOCUMENT_STATUS: Record<string, string> = { signing: "Being signed", signed: "Signed", cancelled: "Cancelled" };

function Documents({ jobId, missing, documents }: Props) {
  const open = documents.some((d) => d.status === "signing");
  if (!documents.length && missing.length) return null;
  return (
    <div className="grid gap-2 rounded-xl border p-4">
      <p className="font-medium">Customer documents</p>
      {documents.length ? (
        <ul className="grid gap-1" aria-label="Customer documents">
          {documents.map((d) => (
            <li key={d.id}>
              <Link href={`/jobs/${jobId}/documents/${d.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                {d.title}: {DOCUMENT_STATUS[d.status] ?? d.status}
              </Link>{" "}
              <span className="text-sm text-muted-foreground">
                (made <LocalTime iso={d.createdAt} format="date" />)
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {!open && !missing.length ? (
        <CreateDocumentButton jobId={jobId} label={documents.length ? "Create a new contract document" : "Create contract document"} />
      ) : null}
    </div>
  );
}

function ReadyCheck({ jobId, contactId, missing, isAdmin }: Props) {
  if (!missing.length) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 p-4 font-medium">
        <CheckCircle2Icon className="size-5 shrink-0" aria-hidden />
        Ready for a contract
      </p>
    );
  }
  const href: Record<ReadyFix, string | null> = {
    contract: `/jobs/${jobId}/contract`,
    job: `/jobs/${jobId}/edit`,
    contact: contactId ? `/contacts/${contactId}/edit` : null,
    company: isAdmin ? "/settings" : null,
    team: isAdmin ? "/team" : null,
  };
  return (
    <div className="grid gap-2 rounded-xl border p-4">
      <p className="font-medium">Still needed before a contract</p>
      <ul className="grid gap-1" aria-label="Still needed before a contract">
        {missing.map((m) => {
          const to = href[m.fix];
          return (
            <li key={m.key}>
              {to ? (
                <Link href={to} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  {m.label}
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center">
                  {m.label} <span className="ml-1 text-muted-foreground">(an owner or admin can do this)</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Detail({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}
