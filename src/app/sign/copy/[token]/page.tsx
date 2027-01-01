import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { LINK_TOKEN } from "@/lib/agreements/links";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Your signed contract",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ContractCopyPage({ params }: PageProps<"/sign/copy/[token]">) {
  return (
    <main className="mx-auto grid w-full max-w-xl gap-6 px-4 py-8 md:px-8">
      <Suspense>
        <Copy params={params} />
      </Suspense>
    </main>
  );
}

async function Copy({ params }: { params: PageProps<"/sign/copy/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = LINK_TOKEN.test(token) ? await supabase.rpc("open_customer_copy_link", { p_token: token }) : { data: null };
  const link = data?.[0];
  if (!link) {
    return (
      <div className="grid gap-2">
        <h1 className="text-xl font-semibold">This link doesn&apos;t work</h1>
        <p className="text-sm text-muted-foreground">Check that the whole link was copied, or ask for a new one.</p>
      </div>
    );
  }
  const contact = `${link.company_name}${link.company_phone ? ` at ${link.company_phone}` : ""}`;
  if (link.state !== "open") {
    return (
      <div className="grid gap-2">
        <h1 className="text-xl font-semibold">{link.state === "replaced" ? "A newer link was sent" : "This link has expired"}</h1>
        <p className="text-sm text-muted-foreground">Ask {contact} for a new link to your signed {link.title}.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-sm text-muted-foreground">{link.company_name}</p>
        <h1 className="text-xl font-semibold">Your signed {link.title}</h1>
        <p className="text-sm text-muted-foreground">Download a copy and keep it for your records.</p>
      </div>
      <a href={`/sign/copy/${token}/file?download=1`} className={buttonVariants({ size: "touch" })}>
        <DownloadIcon aria-hidden />
        Download PDF
      </a>
      <a href={`/sign/copy/${token}/file`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "touch" })}>
        Open in the browser
      </a>
      <p className="text-sm text-muted-foreground">Questions? Contact {contact}.</p>
    </div>
  );
}
