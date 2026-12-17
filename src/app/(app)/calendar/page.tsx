import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export const metadata = { title: "Calendar · ContractorCRM" };

export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" />
      <ComingSoon>Crew schedules will appear here.</ComingSoon>
    </>
  );
}
