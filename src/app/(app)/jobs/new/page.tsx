import { ChevronRightIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/app-shell/page-header";
import { ContactSearch } from "@/components/contacts/contact-search";
import { JobForm } from "@/components/jobs/job-form";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { formatPhone } from "@/lib/contacts/format";
import { getContact, listContacts } from "@/lib/contacts/queries";
import { listMembers } from "@/lib/jobs/queries";
import { EMPTY_JOB } from "@/lib/validation/job";

export const metadata = { title: "New job · ContractorCRM" };

export default async function NewJobPage({ searchParams }: PageProps<"/jobs/new">) {
  const sp = await searchParams;
  const { membership } = await requireMembership();
  if (!isStaffRole(membership.role)) redirect("/jobs");

  const contactId = typeof sp.contact === "string" ? sp.contact : "";
  return contactId ? (
    <JobFormStep contactId={contactId} propertyId={typeof sp.property === "string" ? sp.property : ""} />
  ) : (
    <PickContactStep query={typeof sp.q === "string" ? sp.q : ""} />
  );
}

/** Step 1: who is the job for? */
async function PickContactStep({ query }: { query: string }) {
  const contacts = await listContacts(query);
  return (
    <>
      <PageHeader title="New job" back={{ href: "/jobs", label: "Jobs" }} />
      <div className="grid gap-3 p-4 md:max-w-xl md:p-8">
        <p className="text-sm text-muted-foreground">Who is the job for?</p>
        <ContactSearch initialQuery={query} basePath="/jobs/new" />
        <ButtonLink variant="outline" size="touch" href="/contacts/new">
          <PlusIcon aria-hidden />
          New contact
        </ButtonLink>
        {contacts.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            {query ? `No contacts match “${query}”.` : "No contacts yet. Add one first."}
          </p>
        ) : (
          <ul aria-label="Choose a contact" className="divide-y rounded-xl border">
            {contacts.map((c) => (
              <li key={c.id}>
                <Link href={`/jobs/new?contact=${c.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.display_name}</p>
                    {c.phone ? <p className="truncate text-sm text-muted-foreground">{formatPhone(c.phone)}</p> : null}
                  </div>
                  <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** Step 2: job details. */
async function JobFormStep({ contactId, propertyId }: { contactId: string; propertyId: string }) {
  const [contact, members] = await Promise.all([getContact(contactId), listMembers()]);
  const chosenProperty =
    contact.properties.find((p) => p.id === propertyId)?.id ?? (contact.properties.length === 1 ? contact.properties[0].id : "");

  return (
    <>
      <PageHeader title="New job" back={{ href: `/contacts/${contact.id}`, label: contact.display_name ?? "Contact" }} />
      <div className="p-4 md:max-w-xl md:p-8">
        <JobForm
          contactName={contact.display_name ?? "Contact"}
          properties={contact.properties}
          members={members}
          defaultValues={{ ...EMPTY_JOB, contactId: contact.id, propertyId: chosenProperty }}
        />
      </div>
    </>
  );
}
