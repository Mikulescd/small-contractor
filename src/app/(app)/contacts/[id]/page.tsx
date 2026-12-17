import { ChevronRightIcon, MailIcon, MapPinIcon, MessageSquareIcon, PencilIcon, PhoneIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/app-shell/page-header";
import { ButtonLink } from "@/components/button-link";
import { FormMessage } from "@/components/form-field";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { formatAddress, formatPhone, mapsUrl, smsHref, telHref } from "@/lib/contacts/format";
import { getContact } from "@/lib/contacts/queries";
import { listJobsForContact } from "@/lib/jobs/queries";
import { formatCents } from "@/lib/money";

export const metadata = { title: "Contact · ContractorCRM" };

export default async function ContactPage({ params, searchParams }: PageProps<"/contacts/[id]">) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const [{ membership }, contact] = await Promise.all([requireMembership(), getContact(id)]);
  const jobs = await listJobsForContact(contact.id);
  const canEdit = isStaffRole(membership.role);

  const tel = telHref(contact.phone);
  const sms = smsHref(contact.phone);
  const actions = [
    tel && { href: tel, label: "Call", icon: PhoneIcon },
    sms && { href: sms, label: "Text", icon: MessageSquareIcon },
    contact.email && { href: `mailto:${contact.email}`, label: "Email", icon: MailIcon },
  ].filter((a): a is { href: string; label: string; icon: typeof PhoneIcon } => Boolean(a));

  const contactPerson =
    contact.kind === "business" ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") : "";

  return (
    <>
      <PageHeader title={contact.display_name ?? "Contact"} back={{ href: "/contacts", label: "Contacts" }}>
        {canEdit ? (
          <ButtonLink variant="outline" size="lg" href={`/contacts/${id}/edit`}>
            <PencilIcon aria-hidden />
            Edit
          </ButtonLink>
        ) : null}
      </PageHeader>

      <div className="grid gap-6 p-4 md:max-w-2xl md:p-8">
        {error === "address" ? (
          <FormMessage tone="error">The contact was saved, but the address wasn&apos;t. Please add it again.</FormMessage>
        ) : null}

        {actions.length > 0 ? (
          <div className="grid grid-cols-3 gap-2">
            {actions.map(({ href, label, icon: Icon }) => (
              <a
                key={label}
                href={href}
                className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-medium hover:bg-muted/50"
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </a>
            ))}
          </div>
        ) : null}

        <dl className="grid gap-4 rounded-xl border p-4">
          {contactPerson ? <Detail label="Contact person">{contactPerson}</Detail> : null}
          <Detail label="Phone">{formatPhone(contact.phone) || "—"}</Detail>
          <Detail label="Email">{contact.email ?? "—"}</Detail>
          {contact.source ? <Detail label="Lead source">{contact.source}</Detail> : null}
          {contact.notes ? (
            <Detail label="Notes">
              <span className="whitespace-pre-wrap">{contact.notes}</span>
            </Detail>
          ) : null}
        </dl>

        <section className="grid gap-3" aria-label="Jobs">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Jobs</h2>
            {canEdit ? (
              <ButtonLink size="lg" href={`/jobs/new?contact=${id}`}>
                <PlusIcon aria-hidden />
                New job
              </ButtonLink>
            ) : null}
          </div>
          {jobs.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">No jobs yet.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {jobs.map((j) => (
                <li key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{j.title}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {[j.job_stages?.name, formatCents(j.estimated_value_cents)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-3" aria-label="Properties">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              Properties
            </h2>
            {canEdit ? (
              <ButtonLink variant="outline" size="lg" href={`/contacts/${id}/properties/new`}>
                <PlusIcon aria-hidden />
                Add address
              </ButtonLink>
            ) : null}
          </div>
          {contact.properties.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">No addresses yet.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {contact.properties.map((p) => (
                <li key={p.id} className="flex items-center gap-2 p-3">
                  <p className="min-w-0 flex-1 px-1">{formatAddress(p)}</p>
                  <a
                    href={mapsUrl(p)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${p.street} in maps`}
                    className="inline-flex h-11 items-center gap-1 rounded-lg border px-3 text-sm font-medium hover:bg-muted/50"
                  >
                    <MapPinIcon className="size-4" aria-hidden />
                    Map
                  </a>
                  {canEdit ? (
                    <Link
                      href={`/contacts/${id}/properties/${p.id}/edit`}
                      aria-label={`Edit ${p.street}`}
                      className="inline-flex size-11 items-center justify-center rounded-lg border hover:bg-muted/50"
                    >
                      <PencilIcon className="size-4" aria-hidden />
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}
