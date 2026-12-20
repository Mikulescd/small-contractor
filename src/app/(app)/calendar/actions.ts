"use server";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { addDays, daysBetween, isDay, weekendWarning } from "@/lib/schedule/dates";
import { canScheduleJobs, crewBookingWarnings, jobCrewIds } from "@/lib/schedule/queries";
import type { TextAudience } from "@/lib/schedule/texts";
import { createClient } from "@/lib/supabase/server";
import { inspectionSchema, visitSchema, type InspectionInput, type VisitInput } from "@/lib/validation/schedule";

/** `warnings`: nothing was saved; call again with `confirmed` to go ahead. */
export type ScheduleResult = { error: string } | { warnings: string[] } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to schedule jobs." };
const FAILED = { error: "Couldn't save. Please try again." };

/** My company id, if I may schedule and every id is well formed. */
async function schedulerCompany(...ids: string[]) {
  const { membership } = await requireMembership();
  if (!ids.every((id) => z.uuid().safeParse(id).success)) return null;
  return (await canScheduleJobs(membership)) ? membership.companyId : null;
}

/** Weekend days, and other work the crew has then. With no crew picked, the job's crews are checked. */
async function visitWarnings(
  companyId: string,
  v: { jobId: string; crewId: string | null; start: string; end: string; visitId?: string },
): Promise<string[]> {
  const crewIds = v.crewId ? [v.crewId] : await jobCrewIds(companyId, v.jobId);
  const weekend = weekendWarning(v.start, v.end);
  return [...(weekend ? [weekend] : []), ...(await crewBookingWarnings(companyId, crewIds, v))];
}

/** Adds a work visit, or updates the one with this id. The database puts the crew on the job and moves a Signed job to Scheduled. */
export async function saveVisit(
  jobId: string,
  input: VisitInput,
  { visitId, confirmed = false }: { visitId?: string; confirmed?: boolean } = {},
): Promise<ScheduleResult> {
  const companyId = await schedulerCompany(jobId, ...(visitId === undefined ? [] : [visitId]));
  if (!companyId) return NOT_ALLOWED;
  const parsed = visitSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const { startDate: start, arrivalTime, notes } = parsed.data;
  const end = parsed.data.endDate || start;
  const crewId = parsed.data.crewId || null;
  if (!confirmed) {
    const warnings = await visitWarnings(companyId, { jobId, crewId, start, end, visitId });
    if (warnings.length) return { warnings };
  }

  const values = {
    crew_id: crewId,
    start_date: start,
    end_date: end,
    arrival_time: arrivalTime || null,
    notes: notes || null,
  };
  const supabase = await createClient();
  const { data, error } = await (visitId === undefined
    ? supabase.from("job_visits").insert({ ...values, company_id: companyId, job_id: jobId }).select("id")
    : supabase
        .from("job_visits")
        .update(values)
        .eq("company_id", companyId)
        .eq("job_id", jobId)
        .eq("id", visitId)
        .select("id"));
  if (error || !data.length) return FAILED;
  revalidateApp();
}

/** Calendar drag: moves the whole visit, keeping its length. */
export async function moveVisit(visitId: string, startDate: string, confirmed = false): Promise<ScheduleResult> {
  const companyId = await schedulerCompany(visitId);
  if (!companyId || !isDay(startDate)) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data: visit } = await supabase
    .from("job_visits")
    .select("job_id, crew_id, start_date, end_date")
    .eq("company_id", companyId)
    .eq("id", visitId)
    .maybeSingle();
  if (!visit) return { error: "That visit was removed. Reload the page." };

  const end = addDays(startDate, daysBetween(visit.start_date, visit.end_date));
  if (!confirmed) {
    const warnings = await visitWarnings(companyId, {
      jobId: visit.job_id,
      crewId: visit.crew_id,
      start: startDate,
      end,
      visitId,
    });
    if (warnings.length) return { warnings };
  }
  const { data, error } = await supabase
    .from("job_visits")
    .update({ start_date: startDate, end_date: end })
    .eq("company_id", companyId)
    .eq("id", visitId)
    .select("id");
  if (error || !data.length) return FAILED;
  revalidateApp();
}

export async function deleteVisit(visitId: string): Promise<{ error: string } | undefined> {
  const companyId = await schedulerCompany(visitId);
  if (!companyId) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_visits")
    .delete()
    .eq("company_id", companyId)
    .eq("id", visitId)
    .select("id");
  if (error || !data.length) return { error: "Couldn't remove. Please try again." };
  revalidateApp();
}

/** Remembers who opened a visit's text, so two people don't both send it. RLS decides who may. */
export async function noteTextOpened(visitId: string, audience: TextAudience): Promise<void> {
  const { membership } = await requireMembership();
  if (!z.uuid().safeParse(visitId).success || (audience !== "leaders" && audience !== "crew")) return;
  const supabase = await createClient();
  const { data: visit } = await supabase
    .from("job_visits")
    .select("job_id")
    .eq("company_id", membership.companyId)
    .eq("id", visitId)
    .maybeSingle();
  if (!visit) return;
  const { error } = await supabase
    .from("visit_texts")
    .insert({ company_id: membership.companyId, job_id: visit.job_id, visit_id: visitId, audience });
  if (!error) revalidateApp();
}

/** Blank dates are removed. Someone picked as inspector is assigned to the job by the database. */
export async function saveInspections(jobId: string, input: InspectionInput): Promise<{ error: string } | undefined> {
  const companyId = await schedulerCompany(jobId);
  if (!companyId) return NOT_ALLOWED;
  const parsed = inspectionSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const { customerDate, finalDate, finalTime, inspectorUserId } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("job_inspections").upsert({
    job_id: jobId,
    company_id: companyId,
    customer_date: customerDate || null,
    final_date: finalDate || null,
    final_time: finalTime || null,
    inspector_user_id: inspectorUserId || null,
  });
  if (error) return FAILED;
  revalidateApp();
}
