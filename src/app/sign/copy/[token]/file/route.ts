import { LINK_TOKEN } from "@/lib/agreements/links";
import { streamContractPdf } from "@/lib/contracts/public-pdf";
import { createClient } from "@/lib/supabase/server";

/** The signed contract for a customer's download link (no sign-in), while the link works. */
export async function GET(request: Request, ctx: RouteContext<"/sign/copy/[token]/file">) {
  const { token } = await ctx.params;
  if (!LINK_TOKEN.test(token)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("open_customer_copy_link", { p_token: token });
  const link = data?.[0];
  const download = new URL(request.url).searchParams.get("download") === "1" ? `Signed ${link?.title ?? "contract"}` : null;
  return streamContractPdf(link?.pdf_url, download);
}
