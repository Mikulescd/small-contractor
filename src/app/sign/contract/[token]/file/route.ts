import { LINK_TOKEN } from "@/lib/agreements/links";
import { streamContractPdf } from "@/lib/contracts/public-pdf";
import { createClient } from "@/lib/supabase/server";

/** The filled contract for a signing link (no sign-in), only while the owner can sign with it. */
export async function GET(_request: Request, ctx: RouteContext<"/sign/contract/[token]/file">) {
  const { token } = await ctx.params;
  if (!LINK_TOKEN.test(token)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("open_customer_sign_link", { p_token: token });
  return streamContractPdf(data?.[0]?.pdf_url, null);
}
