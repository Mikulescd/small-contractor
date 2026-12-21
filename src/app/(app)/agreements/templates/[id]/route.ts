import { AGREEMENT_BUCKET, getTemplate } from "@/lib/agreements/queries";
import { requireMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * A template's PDF, to show it on screen. Storage rules decide: people who manage sales, and reps
 * whose agreement was made from it.
 */
export async function GET(_request: Request, ctx: RouteContext<"/agreements/templates/[id]">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getTemplate(membership.companyId, id) : null;
  if (!template) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(AGREEMENT_BUCKET).download(template.storagePath);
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
