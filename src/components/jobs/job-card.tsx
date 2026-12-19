import { formatCents } from "@/lib/money";

type Card = {
  title: string;
  is_insurance: boolean;
  estimated_value_cents: number | null;
  contacts: { display_name: string | null } | null;
  properties: { street: string; city: string | null } | null;
  job_crews: { crews: { name: string } | null }[];
};

/** Shared card body for the board and list. */
export function JobCardContent({ job, ownerName, stageName }: { job: Card; ownerName?: string; stageName?: string }) {
  const where = [job.contacts?.display_name, job.properties?.city].filter(Boolean).join(" · ");
  const crewNames = job.job_crews.flatMap((c) => (c.crews ? [c.crews.name] : [])).join(", ");
  const value = formatCents(job.estimated_value_cents);
  return (
    <div className="grid min-w-0 gap-1">
      <p className="truncate font-medium">{job.title}</p>
      {where ? <p className="truncate text-sm text-muted-foreground">{where}</p> : null}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {stageName ? <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-foreground">{stageName}</span> : null}
        {job.is_insurance ? <span className="rounded-full border px-2 py-0.5">Insurance</span> : null}
        {value ? <span className="font-medium text-foreground">{value}</span> : null}
        {crewNames ? <span className="rounded-full border px-2 py-0.5">{crewNames}</span> : null}
        {ownerName ? <span>{ownerName}</span> : null}
      </div>
    </div>
  );
}
