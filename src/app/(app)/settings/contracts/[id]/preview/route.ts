import { requireMembership } from "@/lib/auth/session";
import { CONTRACT_SAMPLE_NAMES, contractFieldsSchema, contractSampleValues, initialsOf } from "@/lib/contracts/fields";
import { CONTRACT_BUCKET } from "@/lib/contracts/files";
import { getCompanyDocDetails } from "@/lib/contracts/queries";
import { stampContract } from "@/lib/contracts/stamp";
import { getContractTemplate } from "@/lib/contracts/templates";
import { companyToday } from "@/lib/schedule/queries";
import { listScopeItems } from "@/lib/scope/queries";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * A sample of the contract with the boxes it's sent (saved or not) filled in with made-up job
 * details, the company's real details, and names written where signatures go. Nothing is saved.
 */
export async function POST(request: Request, ctx: RouteContext<"/settings/contracts/[id]/preview">) {
  const { id } = await ctx.params;
  const { membership } = await requireMembership();
  const { companyId } = membership;
  if (!(await hasPermission(membership, "manage_sales"))) return new Response("Not allowed", { status: 403 });
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getContractTemplate(companyId, id) : null;
  if (!template) return new Response("Not found", { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = contractFieldsSchema.safeParse((body as { fields?: unknown } | null)?.fields);
  if (!parsed.success) return new Response("Check the boxes", { status: 400 });

  const supabase = await createClient();
  const [file, company, items, today] = await Promise.all([
    supabase.storage.from(CONTRACT_BUCKET).download(template.storagePath),
    getCompanyDocDetails(companyId),
    listScopeItems(companyId),
    companyToday(companyId),
  ]);
  if (file.error || !file.data) return new Response("Not found", { status: 404 });
  const values = contractSampleValues(
    today,
    {
      name: company.legalName,
      address: company.address,
      phone: company.phone,
      email: company.email,
      license: company.licenseNumber,
      warrantyUrl: company.warrantyUrl,
    },
    items,
  );
  const initials = Object.fromEntries(Object.entries(CONTRACT_SAMPLE_NAMES).map(([s, n]) => [s, initialsOf(n)]));
  const pdf = await stampContract({
    template: new Uint8Array(await file.data.arrayBuffer()),
    fields: parsed.data,
    values,
    signatures: {},
    initials: {},
    sampleText: { signatures: CONTRACT_SAMPLE_NAMES, initials },
  });
  return new Response(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="Sample contract.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
