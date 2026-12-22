import { FileTextIcon } from "lucide-react";
import { notFound } from "next/navigation";

import { CancelAgreementButton } from "@/components/agreements/agreement-actions";
import { SignAgreement } from "@/components/agreements/sign-agreement";
import { PageHeader } from "@/components/app-shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, type FieldValues, type Signer } from "@/lib/agreements/fields";
import { getAgreement, getTemplate, OPEN_STATUSES } from "@/lib/agreements/queries";
import { METHOD_LABELS, STATUS_LABELS } from "@/lib/agreements/status";
import { requireMembership } from "@/lib/auth/session";
import { formatRate } from "@/lib/sales/rates";
import { todayIn } from "@/lib/schedule/dates";
import { companyTimeZone } from "@/lib/schedule/queries";
import { hasPermission } from "@/lib/settings/queries";

export const metadata = { title: "Agreement · ContractorCRM" };

export default async function AgreementPage(props: PageProps<"/agreements/[id]">) {
  const { id } = await props.params;
  const me = await requireMembership();
  const { companyId, role, companyName } = me.membership;
  const agreement = /^[0-9a-f-]{36}$/.test(id) ? await getAgreement(companyId, id) : null;
  if (!agreement) notFound();

  const [manages, zone, template] = await Promise.all([
    hasPermission(me.membership, "manage_sales"),
    companyTimeZone(companyId),
    agreement.templateId ? getTemplate(companyId, agreement.templateId) : null,
  ]);
  const signer: Signer | null =
    agreement.status === "waiting_rep" && agreement.userId === me.id
      ? "rep"
      : agreement.status === "waiting_owner" && role === "owner"
        ? "owner"
        : null;
  const open = OPEN_STATUSES.includes(agreement.status);
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(iso));
  const values: FieldValues = {
    effectiveDate: agreement.effectiveDate,
    rateBp: agreement.rateBp,
    tierName: agreement.tierName,
    companyName,
    rep: {
      name: agreement.repSignedName,
      date: agreement.repSignedAt ? todayIn(zone, new Date(agreement.repSignedAt)) : null,
    },
    owner: { name: null, title: null, date: null },
  };
  const repLabel = agreement.repName ?? agreement.repEmail ?? "Sales rep";

  return (
    <>
      <PageHeader
        title={agreement.title}
        back={manages ? { href: "/team", label: "Team" } : { href: "/more", label: "More" }}
      />
      <div className="grid gap-4 p-4 md:max-w-3xl md:p-8">
        <section aria-label="Details" className="grid gap-1 rounded-xl border p-4 text-sm">
          <p className="text-base font-semibold">{STATUS_LABELS[agreement.status]}</p>
          <p>Sales rep: {repLabel}</p>
          {agreement.tierName && agreement.rateBp !== null ? (
            <p>
              Tier: {agreement.tierName} ({formatRate(agreement.rateBp)})
            </p>
          ) : null}
          <p>Effective: {formatDate(agreement.effectiveDate)}</p>
          {agreement.source === "upload" ? <p>Signed outside the app; a copy was attached.</p> : null}
          {agreement.repSignedAt ? (
            <p>
              Rep signed {when(agreement.repSignedAt)} as {agreement.repSignedName}
              {agreement.repMethod ? `, ${METHOD_LABELS[agreement.repMethod]}` : ""}
            </p>
          ) : null}
          {agreement.ownerSignedAt ? (
            <p>
              Owner signed {when(agreement.ownerSignedAt)} as {agreement.ownerSignedName}
              {agreement.ownerTitle ? `, ${agreement.ownerTitle}` : ""}
            </p>
          ) : null}
          {agreement.status === "declined" && agreement.declineReason ? <p>Reason: {agreement.declineReason}</p> : null}
        </section>

        {agreement.filePath ? (
          <a
            href={`/agreements/${agreement.id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ size: "touch" })}
          >
            <FileTextIcon aria-hidden />
            Open the signed PDF
          </a>
        ) : null}

        {open && signer === null ? (
          <p className="text-sm text-muted-foreground">
            {agreement.status === "waiting_rep"
              ? `Waiting for ${repLabel} to sign.`
              : role === "owner"
                ? "Waiting for an owner to sign."
                : "Waiting for an owner to sign. Only owners sign for the company."}
          </p>
        ) : null}
        {manages && open ? <CancelAgreementButton agreementId={agreement.id} /> : null}

        {open && template ? (
          <SignAgreement
            agreementId={agreement.id}
            pdfUrl={`/agreements/templates/${template.id}`}
            pages={template.pages}
            fields={template.fields}
            values={values}
            signatures={agreement.repSignature ? { rep: agreement.repSignature } : {}}
            signer={signer}
            today={todayIn(zone)}
            defaultName={(signer === "rep" ? agreement.repName : me.membership.fullName) ?? me.fullName ?? ""}
          />
        ) : null}
      </div>
    </>
  );
}
