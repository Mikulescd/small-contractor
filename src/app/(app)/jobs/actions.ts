"use server";

import { redirect } from "next/navigation";

import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { FILE_BUCKET } from "@/lib/files/rules";
import { defaultJobTitle } from "@/lib/jobs/constants";
import { listMembers } from "@/lib/jobs/queries";
import { parseMoneyToCents } from "@/lib/money";
import { revalidateApp } from "@/lib/revalidate";
import { companyToday, crewBookingWarnings } from "@/lib/schedule/queries";
import { senderColumns, senderMembers } from "@/lib/schedule/texts";
import { createClient } from "@/lib/supabase/server";
import { jobSchema, moveStageSchema, noteSchema, type JobInput, type NoteInput } from "@/lib/validation/job";
import { nullIfEmpty } from "@/lib/validation/contact";

export type ActionResult = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to do that." };
const INVALID = { error: "Check the highlighted fields." };
const FAILED = { error: "Couldn't save. Please try again." };

/** Turns form input into job columns, filling in a title if left blank. */
async function jobColumns(input: JobInput, companyId: string) {
  const supabase = await createClient();
  const [{ data: contact }, { data: property }] = await Promise.all([
    supabase.from("contacts").select("display_name").eq("company_id", companyId).eq("id", input.contactId).maybeSingle(),
    input.propertyId
      ? supabase
          .from("properties")
          .select("street, contact_id")
          .eq("company_id", companyId)
          .eq("id", input.propertyId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!contact) return null;
  // The address must belong to the chosen contact.
  if (input.propertyId && property?.contact_id !== input.contactId) return null;

  // Only someone who may text the sales rep and leader. Anyone else falls back to the owners.
  const sender = senderColumns(input.textSender);
  if (sender.text_sender_user_id && !senderMembers(await listMembers()).some((m) => m.userId === sender.text_sender_user_id)) {
    sender.text_sender_user_id = null;
  }

  const insurance = input.isInsurance;
  return {
    contact_id: input.contactId,
    property_id: nullIfEmpty(input.propertyId),
    title: input.title || defaultJobTitle(input.jobType, property?.street, contact.display_name),
    job_type: input.jobType,
    is_insurance: insurance,
    owner_user_id: nullIfEmpty(input.ownerUserId),
    ...sender,
    // Insurance details only make sense on insurance jobs.
    insurance_carrier: insurance ? nullIfEmpty(input.insuranceCarrier) : null,
    claim_number: insurance ? nullIfEmpty(input.claimNumber) : null,
    policy_number: insurance ? nullIfEmpty(input.policyNumber) : null,
    adjuster_name: insurance ? nullIfEmpty(input.adjusterName) : null,
    adjuster_phone: insurance ? nullIfEmpty(input.adjusterPhone) : null,
    deductible_cents: insurance ? (parseMoneyToCents(input.deductible) ?? null) : null,
    date_of_loss: insurance ? nullIfEmpty(input.dateOfLoss) : null,
  };
}

/** Saves the job's estimated value, kept in job_values (migration 0029); an empty one is removed. */
async function saveJobValue(supabase: Awaited<ReturnType<typeof createClient>>, companyId: string, jobId: string, input: JobInput) {
  const cents = parseMoneyToCents(input.estimatedValue) ?? null;
  const { error } =
    cents === null
      ? await supabase.from("job_values").delete().eq("company_id", companyId).eq("job_id", jobId)
      : await supabase
          .from("job_values")
          .upsert({ job_id: jobId, company_id: companyId, estimated_value_cents: cents }, { onConflict: "job_id" });
  return error;
}

export async function createJob(input: JobInput): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;
  const parsed = jobSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const companyId = me.membership.companyId;
  const columns = await jobColumns(parsed.data, companyId);
  if (!columns) return { error: "That contact or address no longer exists." };

  const supabase = await createClient();
  const { data: lead } = await supabase
    .from("job_stages")
    .select("id")
    .eq("company_id", companyId)
    .eq("system_key", "lead")
    .single();
  if (!lead) return FAILED;

  // Don't read the row back from the insert: a role limited to its own jobs is only assigned to the
  // job just after it's saved, so RLS would refuse the whole insert.
  const id = crypto.randomUUID();
  const { error } = await supabase.from("jobs").insert({ id, company_id: companyId, stage_id: lead.id, ...columns });
  if (error) return FAILED;
  if (await saveJobValue(supabase, companyId, id, parsed.data)) {
    revalidateApp();
    return { error: "The job was saved, but its estimated value wasn't. Edit the job to add it again." };
  }

  revalidateApp();
  redirect(`/jobs/${id}`);
}

export async function updateJob(jobId: string, input: JobInput): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;
  const parsed = jobSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const companyId = me.membership.companyId;
  const columns = await jobColumns(parsed.data, companyId);
  if (!columns) return { error: "That contact or address no longer exists." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update(columns)
    .eq("company_id", companyId)
    .eq("id", jobId)
    .select("id");
  if (error?.code === "42501") {
    return { error: "You'd lose access to this job. Assign yourself to it first, then change the sales rep." };
  }
  if (error || !data?.length) return FAILED;
  if (await saveJobValue(supabase, companyId, jobId, parsed.data)) return { error: "Couldn't save the estimated value. Please try again." };

  revalidateApp();
  redirect(`/jobs/${jobId}`);
}

export async function deleteJob(jobId: string): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;

  const supabase = await createClient();
  // Remove the stored photos/documents first; deleting the job removes their rows.
  const { data: files } = await supabase
    .from("job_files")
    .select("storage_path, thumb_path")
    .eq("company_id", me.membership.companyId)
    .eq("job_id", jobId);
  const paths = (files ?? []).flatMap((f) => [f.storage_path, f.thumb_path]).filter((p): p is string => !!p);
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from(FILE_BUCKET).remove(paths);
    if (storageError) return { error: "Couldn't delete the job's files. Please try again." };
  }
  const { data, error } = await supabase
    .from("jobs")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("id", jobId)
    .select("id");
  if (error || !data?.length) return { error: "Couldn't delete. Please try again." };

  revalidateApp();
  redirect("/jobs");
}

/**
 * Move a job to another stage (board drag or the stage picker). Staff can choose any stage
 * (Lost needs a reason); crew can move their assigned jobs, but not to Lost.
 */
export async function moveJobStage(jobId: string, stageId: string, lostReason = ""): Promise<ActionResult> {
  const me = await requireMembership();
  const parsed = moveStageSchema.safeParse({ stageId, lostReason });
  if (!parsed.success) return { error: "Pick a stage." };

  const companyId = me.membership.companyId;
  const isStaff = isStaffRole(me.membership.role);
  const supabase = await createClient();

  const { data: stage } = await supabase
    .from("job_stages")
    .select("id, system_key")
    .eq("company_id", companyId)
    .eq("id", parsed.data.stageId)
    .maybeSingle();
  if (!stage) return { error: "That stage no longer exists." };

  const toLost = stage.system_key === "lost";
  if (toLost && !isStaff) return NOT_ALLOWED;
  if (toLost && !parsed.data.lostReason) return { error: "Say why the job was lost." };

  // Crew may only change stage_id (enforced in the database too).
  const update = isStaff
    ? { stage_id: stage.id, lost_reason: toLost ? parsed.data.lostReason : null }
    : { stage_id: stage.id };

  const { data, error } = await supabase
    .from("jobs")
    .update(update)
    .eq("company_id", companyId)
    .eq("id", jobId)
    .select("id");
  if (error || !data?.length) return { error: "Couldn't move the job. Please try again." };

  revalidateApp();
}

export async function addNote(jobId: string, input: NoteInput): Promise<ActionResult> {
  const me = await requireMembership();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { error: "Write a note first." };

  const supabase = await createClient();
  const { error } = await supabase.from("job_activity").insert({
    company_id: me.membership.companyId,
    job_id: jobId,
    kind: "note",
    body: parsed.data.body,
    user_id: me.id,
  });
  if (error) return { error: "Couldn't add the note. Please try again." };

  revalidateApp();
}

export async function assignUser(jobId: string, userId: string): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase
    .from("job_assignments")
    .insert({ company_id: me.membership.companyId, job_id: jobId, user_id: userId });
  // 23505 = already assigned; treat as success.
  if (error && error.code !== "23505") return { error: "Couldn't assign. Please try again." };

  revalidateApp();
}

export async function unassignUser(jobId: string, userId: string): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase
    .from("job_assignments")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("job_id", jobId)
    .eq("user_id", userId);
  if (error) return { error: "Couldn't remove. Please try again." };

  revalidateApp();
}

/**
 * Everyone on the crew can see the job. The database refuses retired crews. Returns `warnings`,
 * without saving, if the crew has other work on this job's dates; call again with `confirmed`.
 */
export async function assignCrew(
  jobId: string,
  crewId: string,
  confirmed = false,
): Promise<{ error: string } | { warnings: string[] } | undefined> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;
  const companyId = me.membership.companyId;

  const supabase = await createClient();
  if (!confirmed) {
    // Dates with a crew picked belong to that crew, so only the ones without matter.
    const { data: visits, error } = await supabase
      .from("job_visits")
      .select("start_date, end_date")
      .eq("company_id", companyId)
      .eq("job_id", jobId)
      .is("crew_id", null)
      .gte("end_date", await companyToday(companyId));
    if (error) return { error: "Couldn't add the crew. Please try again." };
    const found = await Promise.all(
      visits.map((v) => crewBookingWarnings(companyId, [crewId], { jobId, start: v.start_date, end: v.end_date })),
    );
    const warnings = [...new Set(found.flat())];
    if (warnings.length) return { warnings };
  }
  const { error } = await supabase
    .from("job_crews")
    .insert({ company_id: companyId, job_id: jobId, crew_id: crewId });
  // 23505 = already on the job; treat as success.
  if (error && error.code !== "23505") return { error: "Couldn't add the crew. Please try again." };

  revalidateApp();
}

export async function unassignCrew(jobId: string, crewId: string): Promise<ActionResult> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role)) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase
    .from("job_crews")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("job_id", jobId)
    .eq("crew_id", crewId);
  if (error) return { error: "Couldn't remove the crew. Please try again." };

  revalidateApp();
}
