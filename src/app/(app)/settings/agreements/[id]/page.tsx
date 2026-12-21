import { notFound, redirect } from "next/navigation";

import { FieldEditor } from "@/components/agreements/field-editor";
import { PageHeader } from "@/components/app-shell/page-header";
import { getTemplate } from "@/lib/agreements/queries";
import { requireMembership } from "@/lib/auth/session";
import { hasPermission } from "@/lib/settings/queries";

export const metadata = { title: "Agreement boxes · ContractorCRM" };

/** Place the boxes on an agreement template. */
export default async function AgreementBoxesPage(props: PageProps<"/settings/agreements/[id]">) {
  const { id } = await props.params;
  const { membership } = await requireMembership();
  if (!(await hasPermission(membership, "manage_sales"))) redirect("/more");
  const template = /^[0-9a-f-]{36}$/.test(id) ? await getTemplate(membership.companyId, id) : null;
  if (!template) notFound();

  return (
    <>
      <PageHeader title={template.name} back={{ href: "/settings", label: "Settings" }} />
      <div className="grid gap-4 p-4 md:max-w-3xl md:p-8">
        <FieldEditor
          templateId={template.id}
          pdfUrl={`/agreements/templates/${template.id}`}
          pages={template.pages}
          fields={template.fields}
          locked={template.used}
        />
      </div>
    </>
  );
}
