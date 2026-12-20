import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { DeleteButton } from "@/components/delete-button";
import { JobForm } from "@/components/jobs/job-form";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { getContact } from "@/lib/contacts/queries";
import { getJob, listMembers } from "@/lib/jobs/queries";
import type { JobType } from "@/lib/jobs/constants";
import { centsToInput } from "@/lib/money";

import { deleteJob } from "../../actions";
import { senderValue } from "@/lib/schedule/texts";

export const metadata = { title: "Edit job · ContractorCRM" };

export default async function EditJobPage({ params }: PageProps<"/jobs/[id]/edit">) {
  const { id } = await params;
  const [{ membership }, { job }, members] = await Promise.all([requireMembership(), getJob(id), listMembers()]);
  if (!isStaffRole(membership.role)) redirect(`/jobs/${id}`);
  const contact = await getContact(job.contact_id);

  return (
    <>
      <PageHeader title="Edit job" back={{ href: `/jobs/${id}`, label: job.title }} />
      <div className="grid gap-10 p-4 md:max-w-xl md:p-8">
        <JobForm
          jobId={id}
          contactName={contact.display_name ?? "Contact"}
          properties={contact.properties}
          members={members}
          defaultValues={{
            contactId: job.contact_id,
            propertyId: job.property_id ?? "",
            title: job.title,
            jobType: job.job_type as JobType,
            isInsurance: job.is_insurance,
            estimatedValue: centsToInput(job.estimated_value_cents),
            ownerUserId: job.owner_user_id ?? "",
            textSender: senderValue(job, members),
            insuranceCarrier: job.insurance_carrier ?? "",
            claimNumber: job.claim_number ?? "",
            policyNumber: job.policy_number ?? "",
            adjusterName: job.adjuster_name ?? "",
            adjusterPhone: job.adjuster_phone ?? "",
            deductible: centsToInput(job.deductible_cents),
            dateOfLoss: job.date_of_loss ?? "",
          }}
        />
        <section className="grid gap-3 border-t pt-6">
          <h2 className="text-sm font-semibold text-muted-foreground">Danger zone</h2>
          <DeleteButton
            action={deleteJob.bind(null, id)}
            label="Delete job"
            confirmText={`Delete "${job.title}", its timeline and assignments? This can't be undone.`}
          />
        </section>
      </div>
    </>
  );
}
