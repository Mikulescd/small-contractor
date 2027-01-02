import type { Metadata } from "next";
import { Suspense } from "react";

import { SignContract } from "@/components/contracts/sign-contract";
import { LINK_TOKEN } from "@/lib/agreements/links";
import type { PageSize } from "@/lib/agreements/stamp";
import { contractFieldsSchema } from "@/lib/contracts/fields";
import { todayIn } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";

// The link's code is in the address: keep it out of search engines and other sites' logs.
export const metadata: Metadata = {
  title: "Sign your contract",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SignContractByLinkPage({ params }: PageProps<"/sign/contract/[token]">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 md:px-8">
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

async function SignByLink({ params }: { params: PageProps<"/sign/contract/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = LINK_TOKEN.test(token) ? await supabase.rpc("open_customer_sign_link", { p_token: token }) : { data: null };
  const link = data?.[0];
  if (!link) return <Notice title="This link doesn't work">Check that the whole link was copied, or ask for a new one.</Notice>;
  const contact = `${link.company_name}${link.company_phone ? ` at ${link.company_phone}` : ""}`;
  switch (link.state) {
    case "signed":
      return <Notice title="You've already signed">Thank you. Contact {contact} if you have questions.</Notice>;
    case "closed":
      return <Notice title="This contract is no longer open">It was cancelled. Contact {contact} if you have questions.</Notice>;
    case "replaced":
      return <Notice title="A newer link was sent">Use the newest link from {contact}.</Notice>;
    case "expired":
      return <Notice title="This link has expired">Ask {contact} for a new link.</Notice>;
    case "waiting":
      return (
        <Notice title="Not your turn yet">
          The first owner signs before you. Open this link again once they have, or contact {contact}.
        </Notice>
      );
  }

  const fields = contractFieldsSchema.safeParse(link.fields);
  const pages = (Array.isArray(link.pages) ? link.pages : []) as PageSize[];
  if (!fields.success || pages.length === 0 || (link.signer !== "owner1" && link.signer !== "owner2")) {
    return <Notice title="This contract can't be shown">Ask {contact} to send it again.</Notice>;
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-sm text-muted-foreground">{link.company_name}</p>
        <h1 className="text-xl font-semibold">{link.title}</h1>
        <p className="text-sm text-muted-foreground">
          Read the whole contract. Each box that&apos;s yours is highlighted; tap it to sign.
        </p>
      </div>
      <SignContract
        pdfUrl={`/sign/contract/${token}/file`}
        pages={pages}
        fields={fields.data}
        mode={{ kind: "link", token, signer: link.signer }}
        defaultName={link.signer_name ?? ""}
        hasOwner2={link.has_owner2}
        today={todayIn(link.time_zone)}
      />
    </div>
  );
}
