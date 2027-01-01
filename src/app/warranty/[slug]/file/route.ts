import { getPublicEnv } from "@/lib/env";
import { isWarrantySlug } from "@/lib/files/warranty";
import { createClient } from "@/lib/supabase/server";

/**
 * A company's current warranty PDF, for its public page (no sign-in). It's read through the storage
 * link saved when the PDF was uploaded. `?download=1` saves it instead of showing it.
 */
export async function GET(request: Request, ctx: RouteContext<"/warranty/[slug]/file">) {
  const { slug } = await ctx.params;
  const name = slug.toLowerCase();
  if (!isWarrantySlug(name)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("warranty_page", { p_slug: name });
  const url = data?.[0]?.file_url;
  // Only ever fetch this project's own storage.
  const storage = `${getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/sign/warranties/`;
  if (!url || !url.startsWith(storage)) return new Response("Not found", { status: 404 });
  const file = await fetch(url, { cache: "no-store" });
  if (!file.ok || !file.body) return new Response("Not found", { status: 404 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}-warranty.pdf"`,
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
