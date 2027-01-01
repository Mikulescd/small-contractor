import { DownloadIcon, MailIcon, PhoneIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { PdfPages } from "@/components/agreements/pdf-pages";
import { buttonVariants } from "@/components/ui/button";
import type { PageSize } from "@/lib/agreements/stamp";
import { formatPhone, telHref } from "@/lib/contacts/format";
import { getPublicEnv } from "@/lib/env";
import { isWarrantySlug } from "@/lib/files/warranty";
import { createClient } from "@/lib/supabase/server";

/** The company's page details, or null when there's no page at this address. */
const loadPage = cache(async (slug: string) => {
  const name = slug.toLowerCase();
  if (!isWarrantySlug(name)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("warranty_page", { p_slug: name });
  const page = data?.[0];
  if (!page) return null;
  const pages = (Array.isArray(page.pages) ? page.pages : []) as PageSize[];
  // Only show a logo from this project's own storage.
  const storage = `${getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/sign/company-logos/`;
  return {
    slug: name,
    companyName: page.company_name,
    phone: page.phone,
    email: page.email,
    logoUrl: page.logo_url?.startsWith(storage) ? page.logo_url : null,
    pages,
  };
});

export async function generateMetadata({ params }: PageProps<"/warranty/[slug]">): Promise<Metadata> {
  const page = await loadPage((await params).slug);
  return {
    title: page ? `${page.companyName} warranty` : "Warranty",
    robots: { index: false, follow: false },
  };
}

export default function WarrantyPage({ params }: PageProps<"/warranty/[slug]">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-6 px-4 py-6 md:px-8">
      <Suspense>
        <Warranty params={params} />
      </Suspense>
    </main>
  );
}

async function Warranty({ params }: { params: PageProps<"/warranty/[slug]">["params"] }) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  const tel = telHref(page.phone);
  const file = `/warranty/${page.slug}/file`;

  return (
    <>
      <header className="grid gap-3">
        {page.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a storage link, not a site image
          <img src={page.logoUrl} alt={`${page.companyName} logo`} className="max-h-20 max-w-48 object-contain" />
        ) : null}
        <div className="grid gap-1">
          <p className="text-lg font-semibold break-words">{page.companyName}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Warranty</h1>
        </div>
        {tel || page.email ? (
          <div className="flex flex-wrap gap-x-4">
            {tel ? (
              <a href={tel} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
                <PhoneIcon className="size-4" aria-hidden />
                {formatPhone(page.phone)}
              </a>
            ) : null}
            {page.email ? (
              <a href={`mailto:${page.email}`} className="inline-flex min-h-11 items-center gap-2 break-all underline underline-offset-4">
                <MailIcon className="size-4 shrink-0" aria-hidden />
                {page.email}
              </a>
            ) : null}
          </div>
        ) : null}
        <a href={`${file}?download=1`} className={buttonVariants({ size: "touch" })}>
          <DownloadIcon aria-hidden />
          Download PDF
        </a>
      </header>
      <PdfPages url={file} pages={page.pages} />
    </>
  );
}
