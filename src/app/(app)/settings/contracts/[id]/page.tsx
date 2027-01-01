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
        <ContractFieldEditor
          templateId={template.id}
          pdfUrl={`/contracts/templates/${template.id}`}
          pages={template.pages}
          fields={template.fields}
          items={items}
          locked={template.used}
        />
      </div>
    </>
  );
}
