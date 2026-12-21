import { AGREEMENT_BUCKET, getAgreement } from "@/lib/agreements/queries";
import { requireMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** The signed PDF of an agreement, for people allowed to see it (RLS on the agreement and the file). */
export async function GET(_request: Request, ctx: RouteContext<"/agreements/[id]/pdf">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  const agreement = /^[0-9a-f-]{36}$/.test(id) ? await getAgreement(membership.companyId, id) : null;
  if (!agreement?.filePath) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(AGREEMENT_BUCKET).download(agreement.filePath);
  if (error || !data) return new Response("Not found", { status: 404 });
  const name = `${agreement.title} - ${agreement.repName ?? agreement.repEmail ?? "sales rep"}.pdf`.replace(/[^\w .()-]/g, "");
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
