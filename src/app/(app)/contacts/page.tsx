import { ChevronRightIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/app-shell/page-header";
import { ButtonLink } from "@/components/button-link";
import { ContactSearch } from "@/components/contacts/contact-search";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { formatPhone } from "@/lib/contacts/format";
import { CONTACT_LIST_LIMIT, listContacts } from "@/lib/contacts/queries";

export const metadata = { title: "Contacts · ContractorCRM" };

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const [{ membership }, contacts] = await Promise.all([requireMembership(), listContacts(query)]);
  const canEdit = isStaffRole(membership.role);

  return (
    <>
      <PageHeader title="Contacts">
        {canEdit ? (
          <ButtonLink className="hidden md:inline-flex" href="/contacts/new">
            <PlusIcon aria-hidden />
            New contact
          </ButtonLink>
        ) : null}
      </PageHeader>

      <div className="grid gap-3 p-4 md:max-w-3xl md:p-8">
        <ContactSearch initialQuery={query} />

        {contacts.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            {query ? `No contacts match “${query}”.` : canEdit ? "No contacts yet. Add your first one." : "No contacts yet."}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border" aria-label="Contacts">
            {contacts.map((c) => {
              const city = c.properties.find((p) => p.city)?.city;
              const subtitle = [formatPhone(c.phone) || c.email, city].filter(Boolean).join(" · ");
              return (
                <li key={c.id}>
                  <Link href={`/contacts/${c.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{c.display_name}</p>
                      {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
                    </div>
                    <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {contacts.length === CONTACT_LIST_LIMIT ? (
          <p className="text-center text-sm text-muted-foreground">
            Showing the first {CONTACT_LIST_LIMIT}. Search to find others.
          </p>
        ) : null}
      </div>

      {canEdit ? (
        <Link
          href="/contacts/new"
          aria-label="New contact"
          className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-lg md:hidden"
        >
          <PlusIcon className="size-5" aria-hidden />
          New
        </Link>
      ) : null}
    </>
  );
}
