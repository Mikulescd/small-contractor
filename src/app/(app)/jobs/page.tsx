import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export const metadata = { title: "Jobs · RoofCRM" };

export default function JobsPage() {
  return (
    <>
      <PageHeader title="Jobs" />
      <ComingSoon>Your pipeline board and job list will appear here.</ComingSoon>
    </>
  );
}
