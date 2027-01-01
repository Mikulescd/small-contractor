import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { ContractForm } from "@/components/jobs/contract-form";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { getJobContract } from "@/lib/contracts/queries";
import { getJob } from "@/lib/jobs/queries";
import { centsToInput } from "@/lib/money";
import { formatAmount } from "@/lib/scope/items";
import { listScopeItems } from "@/lib/scope/queries";

export const metadata = { title: "Contract details · ContractorCRM" };

export default async function ContractDetailsPage({ params }: PageProps<"/jobs/[id]/contract">) {
  const { id } = await params;
  const { membership } = await requireMembership();
  if (!isStaffRole(membership.role)) redirect(`/jobs/${id}`);
  const [{ job }, { contract, scope }, allItems] = await Promise.all([
    getJob(id),
    getJobContract(membership.companyId, id),
    listScopeItems(membership.companyId),
  ]);
  const answers = new Map(scope.map((s) => [s.itemId, s]));
  // Current items, plus retired ones this job already has.
  const items = allItems.filter((i) => !i.retired || answers.has(i.id));

  return (
    <>
      <PageHeader title="Contract details" back={{ href: `/jobs/${id}#contract-details`, label: job.title }} />
      <div className="grid grid-cols-1 gap-6 p-4 md:max-w-xl md:p-8">
        <ContractForm
          jobId={id}
          isInsurance={job.is_insurance}
          items={items}
          defaultValues={{
            owner2Name: contract?.owner2Name ?? "",
            owner2Phone: contract?.owner2Phone ?? "",
            owner2Email: contract?.owner2Email ?? "",
            deductibleTiming: (contract?.deductibleTiming as "signing" | "commencement" | null) ?? "",
            upgrades: centsToInput(job.upgrades_cents),
            notes: contract?.notes ?? "",
            exclusions: contract?.exclusions ?? "",
            estimatedStart: contract?.estimatedStart ?? "",
            estimatedCompletion: contract?.estimatedCompletion ?? "",
            scope: items.map((i) => {
              const a = answers.get(i.id);
              return {
                itemId: i.id,
                picked: Boolean(a),
                choice: a?.choice ?? "",
                amount: a?.amount == null ? "" : formatAmount(a.amount),
                detail: a?.detail ?? "",
              };
            }),
          }}
        />
      </div>
    </>
  );
}
