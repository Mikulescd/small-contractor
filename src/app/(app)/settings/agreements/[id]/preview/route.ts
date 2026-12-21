import { fieldsSchema, SAMPLE_NAMES, sampleValues } from "@/lib/agreements/fields";
import { AGREEMENT_BUCKET, getTemplate } from "@/lib/agreements/queries";
import { stampAgreement } from "@/lib/agreements/stamp";
import { requireMembership } from "@/lib/auth/session";
import { companyToday } from "@/lib/schedule/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * A sample of the template with the boxes it's sent (saved or not) filled in: today's date, sample
 * names, and the names written where signatures go. Nothing is saved.
 */
export async function POST(request: Request, ctx: RouteContext<"/settings/agreements/[id]/preview">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  if (!(await hasPermission(membership, "manage_sales"))) return new Response("Not allowed", { status: 403 });
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getTemplate(membership.companyId, id) : null;
  if (!template) return new Response("Not found", { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = fieldsSchema.safeParse((body as { fields?: unknown } | null)?.fields);
  if (!parsed.success) return new Response("Check the boxes", { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(AGREEMENT_BUCKET).download(template.storagePath);
  if (error || !data) return new Response("Not found", { status: 404 });
  const pdf = await stampAgreement({
    template: new Uint8Array(await data.arrayBuffer()),
    fields: parsed.data,
    values: sampleValues(await companyToday(membership.companyId), membership.companyName),
    signatures: {},
    signatureText: SAMPLE_NAMES,
  });
  return new Response(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="Sample agreement.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
