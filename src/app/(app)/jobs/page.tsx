import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/app-shell/page-header";
import { JobCardContent } from "@/components/jobs/job-card";
import { JobFilters } from "@/components/jobs/job-filters";
import { PipelineBoard } from "@/components/jobs/pipeline-board";
import { isAdminRole, isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { JOB_LIST_LIMIT, listJobs, listMembers, listStages, parseJobFilters } from "@/lib/jobs/queries";
import { hasPermission } from "@/lib/settings/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "Jobs · ContractorCRM" };

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "board";
  const filters = view === "list" ? parseJobFilters(sp) : {};
  const [{ membership }, stages, jobs, members] = await Promise.all([
    requireMembership(),
    listStages(),
    listJobs(filters),
    listMembers(),
  ]);
  const canEdit = isStaffRole(membership.role);
  const ownJobsOnly = !isAdminRole(membership.role) && !(await hasPermission(membership, "view_all_jobs"));
  const ownerNames = Object.fromEntries(members.map((m) => [m.userId, m.name]));
  const stageNames = Object.fromEntries(stages.map((s) => [s.id, s.name]));
  // Archived stages only show if jobs are still in them.
  const boardStages = stages.filter((s) => !s.is_archived || jobs.some((j) => j.stage_id === s.id));
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader title="Jobs">
        <div className="flex items-center gap-2">
          <nav aria-label="Jobs view" className="flex rounded-lg border p-0.5">
            {(["board", "list"] as const).map((v) => (
              <Link
                key={v}
                href={v === "board" ? "/jobs" : "/jobs?view=list"}
                aria-current={view === v ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium",
                  view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                {v === "board" ? "Board" : "List"}
              </Link>
            ))}
          </nav>
          {canEdit ? (
            <ButtonLink href="/jobs/new" className="hidden md:inline-flex">
              <PlusIcon aria-hidden />
              New job
            </ButtonLink>
          ) : null}
        </div>
      </PageHeader>

      {ownJobsOnly && jobs.length > 0 ? (
        <p className="px-4 pt-4 text-sm text-muted-foreground md:px-8">Showing only your jobs.</p>
      ) : null}
      {view === "board" ? (
        <div className="pt-4">
          {jobs.length === 0 ? (
            <p className="mx-4 mb-4 rounded-xl border border-dashed p-6 text-center text-muted-foreground md:mx-8">
              {canEdit ? "No jobs yet. Create one from a contact or with New job." : "No jobs assigned to you yet."}
            </p>
          ) : null}
          <PipelineBoard stages={boardStages} jobs={jobs} ownerNames={ownerNames} canMarkLost={canEdit} />
        </div>
      ) : (
        <div className="grid gap-3 p-4 md:max-w-3xl md:p-8">
          <JobFilters filters={filters} stages={stages} members={members} />
          {jobs.length === 0 ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
              {hasFilters ? "No jobs match these filters." : "No jobs yet."}
            </p>
          ) : (
            <ul aria-label="Jobs" className="divide-y rounded-xl border">
              {jobs.map((job) => (
                <li key={job.id}>
                  <Link href={`/jobs/${job.id}`} className="block px-4 py-3 hover:bg-muted/50">
                    <JobCardContent
                      job={job}
                      stageName={stageNames[job.stage_id]}
                      ownerName={job.owner_user_id ? ownerNames[job.owner_user_id] : undefined}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {jobs.length === JOB_LIST_LIMIT ? (
            <p className="text-center text-sm text-muted-foreground">Showing the {JOB_LIST_LIMIT} most recent. Filter to find others.</p>
          ) : null}
        </div>
      )}

      {canEdit ? (
        <Link
          href="/jobs/new"
          aria-label="New job"
          className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-lg md:hidden"
        >
          <PlusIcon className="size-5" aria-hidden />
          New
        </Link>
      ) : null}
    </>
  );
}
