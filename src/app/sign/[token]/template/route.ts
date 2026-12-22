import { LINK_TOKEN } from "@/lib/agreements/links";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * The agreement's template PDF for a signing link (no sign-in). It's read through the storage link
 * saved with the signing link, and only while the link can still be used to sign.
 */
export async function GET(_request: Request, ctx: RouteContext<"/sign/[token]/template">) {
  const { token } = await ctx.params;
  if (!LINK_TOKEN.test(token)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("open_agreement_link", { p_token: token });
  const url = data?.[0]?.template_url;
  // Only ever fetch this project's own storage.
  const storage = `${getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/sign/agreements/`;
  if (!url || !url.startsWith(storage)) return new Response("Not found", { status: 404 });
  const file = await fetch(url, { cache: "no-store" });
  if (!file.ok || !file.body) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
