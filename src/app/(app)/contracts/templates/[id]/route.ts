import { requireMembership } from "@/lib/auth/session";
import { CONTRACT_BUCKET } from "@/lib/contracts/files";
import { getContractTemplate } from "@/lib/contracts/templates";
import { createClient } from "@/lib/supabase/server";

/** A contract template's PDF, to show it on screen. Storage rules decide who can read it (staff). */
export async function GET(_request: Request, ctx: RouteContext<"/contracts/templates/[id]">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getContractTemplate(membership.companyId, id) : null;
  if (!template) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(CONTRACT_BUCKET).download(template.storagePath);
  if (error || !data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
