import { MapPinIcon, PencilIcon, PhoneIcon } from "lucide-react";
import Link from "next/link";

import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/app-shell/page-header";
import { LocalTime } from "@/components/local-time";
import { AssignPanel } from "@/components/jobs/assign-panel";
import { ContractSummary } from "@/components/jobs/contract-summary";
import { CrewPanel } from "@/components/jobs/crew-panel";
import { FileUploader } from "@/components/jobs/file-uploader";
import { JobFiles } from "@/components/jobs/job-files";
import { NoteForm } from "@/components/jobs/note-form";
import { StagePicker } from "@/components/jobs/stage-picker";
import { JobSchedulePanel } from "@/components/schedule/job-schedule-panel";
import { isAdminRole, isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { formatAddress, formatPhone, mapsUrl, telHref } from "@/lib/contacts/format";
import { getCompanyDocDetails, getJobContract } from "@/lib/contracts/queries";
import { appliesToJob } from "@/lib/contracts/files";
import { missingForContract } from "@/lib/contracts/ready";
import { listContractTemplates } from "@/lib/contracts/templates";
import { listJobDocuments } from "@/lib/contracts/documents";
import { listCrewPeople, listCrews } from "@/lib/crews/queries";
import { jobTypeLabel } from "@/lib/jobs/constants";
import { listJobFiles } from "@/lib/jobs/files";
import { getJob, listMembers, listStages } from "@/lib/jobs/queries";
import { formatCents } from "@/lib/money";
import { listScopeItems } from "@/lib/scope/queries";
import { canScheduleJobs, companyToday, getJobSchedule, getOpenedTexts, getTextWording } from "@/lib/schedule/queries";
import { senderLabel, senderValue, textDrafts } from "@/lib/schedule/texts";

export const metadata = { title: "Job · ContractorCRM" };

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const me = await requireMembership();
  const [
    { job, seesValue, assignedUserIds, assignedCrewIds, activity },
    stages,
    members,
    files,
    crews,
    { people },
    schedule,
    canSchedule,
    today,
    wording,
    { contract, scope },
    scopeItems,
    companyDocs,
    contractTemplates,
    documents,
  ] = await Promise.all([
    getJob(id),
    listStages(),
    listMembers(),
    listJobFiles(id),
    listCrews(me.membership.companyId),
    listCrewPeople(me.membership.companyId),
    getJobSchedule(me.membership.companyId, id),
    canScheduleJobs(me.membership),
    companyToday(me.membership.companyId),
    getTextWording(me.membership.companyId),
    getJobContract(me.membership.companyId, id),
    listScopeItems(me.membership.companyId),
    getCompanyDocDetails(me.membership.companyId),
    listContractTemplates(me.membership.companyId),
    listJobDocuments(me.membership.companyId, id),
  ]);
  const canEdit = isStaffRole(me.membership.role);
  const names = Object.fromEntries(members.map((m) => [m.userId, m.name]));
  const jobCrews = crews.map((c) => ({
    id: c.id,
    name: c.name,
    retired: c.retired,
    members: people
      .filter((p) => c.memberKeys.includes(p.key))
      .map((p) => ({ id: p.key, name: p.name, isLeader: p.key === c.leaderKey })),
  }));
  const stageNames = Object.fromEntries(stages.map((s) => [s.id, s.name]));
  const pickerStages = stages.filter((s) => !s.is_archived || s.id === job.stage_id);
  const contact = job.contacts;
  const property = job.properties;
  const tel = telHref(contact?.phone);
  const rep = job.owner_user_id ? members.find((m) => m.userId === job.owner_user_id) : undefined;
  // The customer contracts this job gets, in order. Crew can't read templates, so theirs is empty.
  const jobContracts = contractTemplates.filter((t) => t.ready && appliesToJob(t.appliesTo, job.is_insurance));
  const missing = canEdit
    ? missingForContract({
        customer: { name: contact?.display_name ?? null, phone: contact?.phone ?? null, email: contact?.email ?? null },
        hasAddress: Boolean(property),
        isInsurance: job.is_insurance,
        insurance: { carrier: job.insurance_carrier, claimNumber: job.claim_number, deductibleCents: job.deductible_cents },
        rep: job.owner_user_id ? { name: rep?.fullName ?? null, phone: rep?.phone ?? null, email: rep?.email ?? null } : null,
        contract,
        scopeCount: scope.length,
        company: companyDocs,
        contractCount: jobContracts.length,
      })
    : [];

  // Nothing to text about once the work is over or the job is lost.
  const ahead = job.job_stages?.system_key === "lost" ? [] : schedule.visits.filter((v) => v.endDate >= today);
  const opened = await getOpenedTexts(me.membership.companyId, ahead, names);
  const texts = Object.fromEntries(
    ahead.map((v) => [
      v.id,
      textDrafts({
        me: { id: me.id, role: me.membership.role, companyName: me.membership.companyName },
        visit: v,
        job: {
          customer: contact?.display_name ?? null,
          address: property && formatAddress(property),
          salesRepId: job.owner_user_id,
          startDate: schedule.visits[0].startDate, // soonest first
          crewIds: assignedCrewIds,
        },
        crews,
        people,
        templates: wording,
        opened: opened[v.id] ?? {},
      }),
    ]),
  );

  return (
    <>
      <PageHeader title={job.title} back={{ href: "/jobs", label: "Jobs" }}>
        {canEdit ? (
          <ButtonLink variant="outline" size="lg" href={`/jobs/${id}/edit`}>
            <PencilIcon aria-hidden />
            Edit
          </ButtonLink>
        ) : null}
      </PageHeader>

      {/* grid-cols-1 lets columns shrink: a long name in a dropdown would stretch the page past a phone's width. */}
      <div className="grid grid-cols-1 gap-6 p-4 md:max-w-2xl md:p-8">
        <Section title="Stage">
          <StagePicker jobId={id} stages={pickerStages} currentStageId={job.stage_id} canMarkLost={canEdit} />
          {job.job_stages?.system_key === "lost" && job.lost_reason ? (
            <p className="text-sm">
              <span className="text-muted-foreground">Lost because: </span>
              {job.lost_reason}
            </p>
          ) : null}
        </Section>

        <Section title="Customer">
          <div className="grid gap-3 rounded-xl border p-4">
            {contact ? (
              <Link href={`/contacts/${contact.id}`} className="font-medium underline-offset-4 hover:underline">
                {contact.display_name}
              </Link>
            ) : null}
            {property ? <p>{formatAddress(property)}</p> : <p className="text-muted-foreground">No address</p>}
            <div className="grid grid-cols-2 gap-2">
              {tel ? (
                <a href={tel} className="flex h-12 items-center justify-center gap-2 rounded-lg border font-medium hover:bg-muted/50">
                  <PhoneIcon className="size-4" aria-hidden />
                  Call
                </a>
              ) : null}
              {property ? (
                <a
                  href={mapsUrl(property)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-12 items-center justify-center gap-2 rounded-lg border font-medium hover:bg-muted/50"
                >
                  <MapPinIcon className="size-4" aria-hidden />
                  Map
                </a>
              ) : null}
            </div>
          </div>
        </Section>

        <Section title="Schedule">
          <JobSchedulePanel
            jobId={id}
            schedule={schedule}
            crews={jobCrews.map((c) => ({ id: c.id, name: c.name, retired: c.retired }))}
            defaultCrewId={assignedCrewIds.length === 1 ? assignedCrewIds[0] : null}
            members={members.map((m) => ({ userId: m.userId, name: m.name }))}
            salesRep={job.owner_user_id ? (names[job.owner_user_id] ?? null) : null}
            canSchedule={canSchedule}
            texts={texts}
          />
        </Section>

        <Section title="Photos & documents">
          <FileUploader companyId={me.membership.companyId} jobId={id}>
            <JobFiles photos={files.photos} documents={files.documents} names={names} myUserId={me.id} isStaff={canEdit} />
          </FileUploader>
        </Section>

        <Section title="Details">
          <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4">
            <Detail label="Job type">{jobTypeLabel(job.job_type)}</Detail>
            <Detail label="Payment">{job.is_insurance ? "Insurance" : "Retail"}</Detail>
            {seesValue ? <Detail label="Estimated value">{formatCents(job.estimated_value_cents) || "—"}</Detail> : null}
            <Detail label="Sales rep">{job.owner_user_id ? (names[job.owner_user_id] ?? "—") : "Unassigned"}</Detail>
            <Detail label="Who texts the sales rep and crew leader">{senderLabel(senderValue(job, members), members)}</Detail>
          </dl>
        </Section>

        {job.is_insurance ? (
          <Section title="Insurance claim">
            <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4">
              <Detail label="Carrier">{job.insurance_carrier ?? "—"}</Detail>
              <Detail label="Claim #">{job.claim_number ?? "—"}</Detail>
              <Detail label="Adjuster">{job.adjuster_name ?? "—"}</Detail>
              {/* Two columns: this spot is directly under Claim #. */}
              <Detail label="Policy #">{job.policy_number ?? "—"}</Detail>
              <Detail label="Adjuster phone">
                {telHref(job.adjuster_phone) ? (
                  <a href={telHref(job.adjuster_phone)!} className="underline underline-offset-4">
                    {formatPhone(job.adjuster_phone)}
                  </a>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Deductible">{formatCents(job.deductible_cents) || "—"}</Detail>
              <Detail label="Date of loss">
                {job.date_of_loss ? <LocalTime iso={`${job.date_of_loss}T12:00:00`} format="date" /> : "—"}
              </Detail>
            </dl>
          </Section>
        ) : null}

        <Section title="Contract details">
          <ContractSummary
            jobId={id}
            contactId={contact?.id ?? null}
            isInsurance={job.is_insurance}
            contract={contract}
            scope={scope}
            items={scopeItems}
            deductibleCents={job.deductible_cents}
            upgradesCents={job.upgrades_cents}
            seesMoney={seesValue}
            canEdit={canEdit}
            isAdmin={isAdminRole(me.membership.role)}
            missing={missing}
            contractNames={jobContracts.map((t) => t.name)}
            documents={documents}
          />
        </Section>

        <Section title="Crews">
          <CrewPanel jobId={id} crews={jobCrews} assignedCrewIds={assignedCrewIds} canEdit={canEdit} />
        </Section>

        <Section title="Assigned">
          <AssignPanel jobId={id} members={members} assignedUserIds={assignedUserIds} canEdit={canEdit} />
        </Section>

        <Section title="Timeline">
          <NoteForm jobId={id} />
          <ol aria-label="Timeline" className="grid gap-4 border-l pl-4">
            {activity.map((a) => {
              const who = a.user_id ? (names[a.user_id] ?? "Someone") : "System";
              const data = (a.data ?? {}) as { from_stage_id?: string };
              return (
                <li key={a.id} className="grid gap-1">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{who}</span> · <LocalTime iso={a.created_at} />
                  </p>
                  {a.kind === "stage_change" ? (
                    <p className="text-sm">
                      Moved {data.from_stage_id && stageNames[data.from_stage_id] ? `from ${stageNames[data.from_stage_id]} ` : ""}
                      to <span className="font-medium">{a.body}</span>
                    </p>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{a.body}</p>
                  )}
                </li>
              );
            })}
            <li className="grid gap-1">
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{job.created_by ? (names[job.created_by] ?? "Someone") : "System"}</span> ·{" "}
                <LocalTime iso={job.created_at} />
              </p>
              <p className="text-sm">Created the job</p>
            </li>
          </ol>
        </Section>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section id={title.toLowerCase().replace(/[^a-z]+/g, "-")} aria-label={title} className="grid scroll-mt-4 grid-cols-1 gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}
