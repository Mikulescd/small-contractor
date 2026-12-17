import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { PropertyForm } from "@/components/contacts/property-form";
import { DeleteButton } from "@/components/delete-button";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { getProperty } from "@/lib/contacts/queries";

import { deleteProperty } from "../../../../actions";

export const metadata = { title: "Edit address · ContractorCRM" };

export default async function EditPropertyPage({ params }: PageProps<"/contacts/[id]/properties/[propertyId]/edit">) {
  const { id, propertyId } = await params;
  const [{ membership }, property] = await Promise.all([requireMembership(), getProperty(id, propertyId)]);
  if (!isStaffRole(membership.role)) redirect(`/contacts/${id}`);

  return (
    <>
      <PageHeader
        title="Edit address"
        back={{ href: `/contacts/${id}`, label: property.contacts?.display_name ?? "Contact" }}
      />
      <div className="grid gap-10 p-4 md:max-w-xl md:p-8">
        <PropertyForm
          contactId={id}
          propertyId={propertyId}
          defaultValues={{
            street: property.street,
            city: property.city ?? "",
            state: property.state ?? "",
            zip: property.zip ?? "",
          }}
        />
        <section className="grid gap-3 border-t pt-6">
          <h2 className="text-sm font-semibold text-muted-foreground">Danger zone</h2>
          <DeleteButton
            action={deleteProperty.bind(null, id, propertyId)}
            label="Delete address"
            confirmText={`Delete ${property.street}? This can't be undone.`}
          />
        </section>
      </div>
    </>
  );
}
