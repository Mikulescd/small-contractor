import "server-only";

import { getPublicEnv } from "@/lib/env";

/**
 * Streams a contract PDF for someone who isn't signed in, through the storage link saved with their
 * link. Only ever fetches this project's own storage.
 */
export async function streamContractPdf(url: string | null | undefined, download: string | null): Promise<Response> {
  const storage = `${getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/sign/contracts/`;
  if (!url || !url.startsWith(storage)) return new Response("Not found", { status: 404 });
  const file = await fetch(url, { cache: "no-store" });
  if (!file.ok || !file.body) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": download ? `attachment; filename="${download.replace(/[^\w .-]/g, "")}.pdf"` : "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
