import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { ContactForm } from "@/components/contacts/contact-form";
import { DeleteButton } from "@/components/delete-button";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { getContact } from "@/lib/contacts/queries";

import { deleteContact } from "../../actions";

export const metadata = { title: "Edit contact · ContractorCRM" };

export default async function EditContactPage({ params }: PageProps<"/contacts/[id]/edit">) {
  const { id } = await params;
  const [{ membership }, contact] = await Promise.all([requireMembership(), getContact(id)]);
  if (!isStaffRole(membership.role)) redirect(`/contacts/${id}`);

  return (
    <>
      <PageHeader title="Edit contact" back={{ href: `/contacts/${id}`, label: contact.display_name ?? "Contact" }} />
      <div className="grid gap-10 p-4 md:max-w-xl md:p-8">
        <ContactForm
          mode="edit"
          contactId={id}
          defaultValues={{
            kind: contact.kind === "business" ? "business" : "person",
            firstName: contact.first_name ?? "",
            lastName: contact.last_name ?? "",
            businessName: contact.business_name ?? "",
            email: contact.email ?? "",
            phone: contact.phone ?? "",
            source: contact.source ?? "",
            notes: contact.notes ?? "",
          }}
        />
        <section className="grid gap-3 border-t pt-6">
          <h2 className="text-sm font-semibold text-muted-foreground">Danger zone</h2>
          <DeleteButton
            action={deleteContact.bind(null, id)}
            label="Delete contact"
            confirmText={`Delete ${contact.display_name} and all their addresses? This can't be undone.`}
          />
        </section>
      </div>
    </>
  );
}
