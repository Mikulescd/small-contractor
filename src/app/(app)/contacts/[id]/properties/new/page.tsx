import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { PropertyForm } from "@/components/contacts/property-form";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { getContact } from "@/lib/contacts/queries";

export const metadata = { title: "Add address · ContractorCRM" };

export default async function NewPropertyPage({ params }: PageProps<"/contacts/[id]/properties/new">) {
  const { id } = await params;
  const [{ membership }, contact] = await Promise.all([requireMembership(), getContact(id)]);
  if (!isStaffRole(membership.role)) redirect(`/contacts/${id}`);

  return (
    <>
      <PageHeader title="Add address" back={{ href: `/contacts/${id}`, label: contact.display_name ?? "Contact" }} />
      <div className="p-4 md:max-w-xl md:p-8">
        <PropertyForm contactId={id} />
      </div>
    </>
  );
}
