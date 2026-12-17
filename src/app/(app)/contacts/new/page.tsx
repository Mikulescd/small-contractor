import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { ContactForm } from "@/components/contacts/contact-form";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";

export const metadata = { title: "New contact · ContractorCRM" };

export default async function NewContactPage() {
  const { membership } = await requireMembership();
  if (!isStaffRole(membership.role)) redirect("/contacts");

  return (
    <>
      <PageHeader title="New contact" back={{ href: "/contacts", label: "Contacts" }} />
      <div className="p-4 md:max-w-xl md:p-8">
        <ContactForm mode="create" />
      </div>
    </>
  );
}
