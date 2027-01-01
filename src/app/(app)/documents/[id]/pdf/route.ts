import { requireMembership } from "@/lib/auth/session";
import { getCustomerDocument } from "@/lib/contracts/documents";
import { CONTRACT_BUCKET } from "@/lib/contracts/files";
import { createClient } from "@/lib/supabase/server";

/** A customer document's PDF: the signed copy once finished, otherwise the filled one. Staff who can see the job. */
export async function GET(request: Request, ctx: RouteContext<"/documents/[id]/pdf">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  const doc = /^[0-9a-f-]{36}$/.test(id) ? await getCustomerDocument(membership.companyId, id) : null;
  if (!doc) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(CONTRACT_BUCKET).download(doc.filePath ?? doc.filledPath);
  if (error || !data) return new Response("Not found", { status: 404 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  const name = `${doc.status === "signed" ? "Signed " : ""}${doc.title}`.replace(/[^\w .,-]/g, "");
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": download ? `attachment; filename="${name}.pdf"` : "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
