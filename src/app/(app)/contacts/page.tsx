import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export const metadata = { title: "Contacts · RoofCRM" };

export default function ContactsPage() {
  return (
    <>
      <PageHeader title="Contacts" />
      <ComingSoon>Homeowners and businesses will appear here.</ComingSoon>
    </>
  );
}
