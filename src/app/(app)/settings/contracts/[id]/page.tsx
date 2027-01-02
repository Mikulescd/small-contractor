import { notFound, redirect } from "next/navigation";

import { ContractFieldEditor } from "@/components/agreements/contract-field-editor";
import { PageHeader } from "@/components/app-shell/page-header";
import { requireMembership } from "@/lib/auth/session";
import { getContractTemplate } from "@/lib/contracts/templates";
import { listScopeItems } from "@/lib/scope/queries";
import { hasPermission } from "@/lib/settings/queries";

export const metadata = { title: "Contract boxes · ContractorCRM" };

/** Place the boxes on a customer contract. */
export default async function ContractBoxesPage(props: PageProps<"/settings/contracts/[id]">) {
  const { id } = await props.params;
  const { membership } = await requireMembership();
  if (!(await hasPermission(membership, "manage_sales"))) redirect("/more");
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getContractTemplate(membership.companyId, id) : null;
  if (!template) notFound();
  const items = await listScopeItems(membership.companyId);

  return (
    <>
      <PageHeader title={template.name} back={{ href: "/settings", label: "Settings" }} />
      <div className="grid gap-4 p-4 md:max-w-3xl md:p-8">
        <aside aria-label="Tips for this contract" className="grid gap-2 rounded-xl border bg-muted/40 p-4 text-sm">
          <p>
            <span className="font-medium">Second owner:</span> if this PDF has only one line for the owner&apos;s
            signature or initials, Suggest boxes won&apos;t add Owner 2 boxes. Add an Owner 2 box yourself next to each
            Owner 1 signature, initials and date box. On jobs without a second owner, they stay blank.
          </p>
          {template.used ? (
            <p>
              <span className="font-medium">Already used:</span> changes to the boxes apply to documents made from now
              on. Documents already made or signed keep the boxes they were made with.
            </p>
          ) : null}
        </aside>
        <ContractFieldEditor
          templateId={template.id}
          pdfUrl={`/contracts/templates/${template.id}`}
          pages={template.pages}
          fields={template.fields}
          items={items}
        />
      </div>
    </>
  );
}
