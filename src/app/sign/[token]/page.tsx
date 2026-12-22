import type { Metadata } from "next";
import { Suspense } from "react";

import { SignAgreement } from "@/components/agreements/sign-agreement";
import { fieldsSchema, formatDate, type FieldValues } from "@/lib/agreements/fields";
import { LINK_TOKEN } from "@/lib/agreements/links";
import type { PageSize } from "@/lib/agreements/stamp";
import { formatRate } from "@/lib/sales/rates";
import { todayIn } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";

// The link's code is in the address: keep it out of search engines and other sites' logs.
export const metadata: Metadata = {
  title: "Sign your agreement · ContractorCRM",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SignByLinkPage({ params }: PageProps<"/sign/[token]">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 md:px-8">
      <p className="text-xl font-semibold tracking-tight">ContractorCRM</p>
      <Suspense>
        <SignByLink params={params} />
      </Suspense>
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

async function SignByLink({ params }: { params: PageProps<"/sign/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = LINK_TOKEN.test(token) ? await supabase.rpc("open_agreement_link", { p_token: token }) : { data: null };
  const link = data?.[0];

  if (!link) {
    return <Notice title="This link doesn't work">Check that the whole link was copied, or ask for a new one.</Notice>;
  }
  switch (link.state) {
    case "signed":
      return (
        <Notice title="This agreement has already been signed">
          Your {link.title} with {link.company_name} is signed. You&apos;ll get a notice in ContractorCRM once an owner
          has signed too.
        </Notice>
      );
    case "closed":
      return (
        <Notice title="This agreement is no longer open">
          It was cancelled or declined. Contact {link.company_name} if you have questions.
        </Notice>
      );
    case "replaced":
      return (
        <Notice title="A newer link was sent">
          This link was replaced by a newer one. Use the newest link from {link.company_name}, or sign in ContractorCRM.
        </Notice>
      );
    case "expired":
      return (
        <Notice title="This link has expired">
          Ask {link.company_name} for a new link, or sign in ContractorCRM.
        </Notice>
      );
  }

  const fields = fieldsSchema.safeParse(link.fields);
  const pages = (Array.isArray(link.pages) ? link.pages : []) as PageSize[];
  if (!fields.success || pages.length === 0) {
    return <Notice title="This agreement can't be shown">Ask {link.company_name} to send it again.</Notice>;
  }
  const values: FieldValues = {
    effectiveDate: link.effective_date,
    rateBp: link.rate_bp,
    tierName: link.tier_name,
    companyName: link.company_name,
    rep: { name: null, date: null },
    owner: { name: null, title: null, date: null },
  };

  return (
    <>
      <section aria-label="Details" className="grid gap-1 rounded-xl border p-4 text-sm">
        <h1 className="text-lg font-semibold">{link.title}</h1>
        <p>With {link.company_name}</p>
        {link.tier_name && link.rate_bp !== null ? (
          <p>
            Tier: {link.tier_name} ({formatRate(link.rate_bp)})
          </p>
        ) : null}
        <p>Effective: {formatDate(link.effective_date)}</p>
      </section>
      <SignAgreement
        agreementId=""
        linkToken={token}
        pdfUrl={`/sign/${token}/template`}
        pages={pages}
        fields={fields.data}
        values={values}
        signatures={{}}
        signer="rep"
        today={todayIn(link.time_zone)}
        defaultName={link.rep_name ?? ""}
      />
    </>
  );
}
