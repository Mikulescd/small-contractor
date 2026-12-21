import "server-only";

import { headers } from "next/headers";

import { isStaffRole } from "@/lib/auth/roles";
import type { CurrentMembership } from "@/lib/auth/session";
import { bookingWarning, todayIn } from "@/lib/schedule/dates";
import { DEFAULT_TEXTS, type OpenedText, type TextAudience } from "@/lib/schedule/texts";
import { hasPermission } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

/** Same rule as can_schedule_jobs() in the database. */
export async function canScheduleJobs(me: CurrentMembership): Promise<boolean> {
  return isStaffRole(me.role) && (await hasPermission(me, "schedule_jobs"));
}

/** This company's time zone if set, or where the viewer is (Vercel adds the header). Always valid. */
export async function companyTimeZone(companyId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("time_zone").eq("id", companyId).maybeSingle();
  const zone =
    data?.time_zone ??
    (await headers()).get("x-vercel-ip-timezone") ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    todayIn(zone);
    return zone;
  } catch {
    return "UTC"; // not a time zone
  }
}

/** Today for this company, in its time zone. */
export async function companyToday(companyId: string): Promise<string> {
  return todayIn(await companyTimeZone(companyId));
}

const JOB = "title, owner_user_id, contacts(display_name), properties(street, city, state, zip), job_stages(system_key)";

/** Work visits and inspections between two days (inclusive). Lost jobs are left out. */
export async function listSchedule(companyId: string, from: string, to: string) {
  const supabase = await createClient();
  const [visits, inspections] = await Promise.all([
    supabase
      .from("job_visits")
      .select(`id, job_id, crew_id, start_date, end_date, arrival_time, notes, updated_at, jobs(${JOB})`)
      .eq("company_id", companyId)
      .lte("start_date", to)
      .gte("end_date", from)
      .order("start_date")
      .order("arrival_time", { nullsFirst: false }),
    supabase
      .from("job_inspections")
      .select(`job_id, customer_date, final_date, final_time, inspector_user_id, jobs(${JOB})`)
      .eq("company_id", companyId)
      .or(`and(customer_date.gte.${from},customer_date.lte.${to}),and(final_date.gte.${from},final_date.lte.${to})`),
  ]);
  const error = visits.error ?? inspections.error;
  if (error) throw new Error(`Could not load the schedule: ${error.message}`);
  const active = (row: { jobs: { job_stages: { system_key: string | null } | null } | null }) =>
    row.jobs !== null && row.jobs.job_stages?.system_key !== "lost";

  return {
    visits: (visits.data ?? []).filter(active).map((v) => ({
      id: v.id,
      jobId: v.job_id,
      crewId: v.crew_id,
      startDate: v.start_date,
      endDate: v.end_date,
      arrivalTime: v.arrival_time?.slice(0, 5) ?? null,
      notes: v.notes,
      updatedAt: v.updated_at,
      salesRepId: v.jobs?.owner_user_id ?? null,
      title: v.jobs?.title ?? "",
      customer: v.jobs?.contacts?.display_name ?? null,
      address: v.jobs?.properties ?? null,
    })),
    inspections: (inspections.data ?? []).filter(active).flatMap((i) => {
      const job = {
        jobId: i.job_id,
        title: i.jobs?.title ?? "",
        customer: i.jobs?.contacts?.display_name ?? null,
        address: i.jobs?.properties ?? null,
        inspectorId: i.inspector_user_id ?? i.jobs?.owner_user_id ?? null,
      };
      return [
        { ...job, kind: "customer" as const, date: i.customer_date, time: null },
        { ...job, kind: "final" as const, date: i.final_date, time: i.final_time?.slice(0, 5) ?? null },
      ].flatMap((x) => (x.date && x.date >= from && x.date <= to ? [{ ...x, date: x.date }] : []));
    }),
  };
}
export type Schedule = Awaited<ReturnType<typeof listSchedule>>;
export type ScheduledVisit = Schedule["visits"][number];
export type ScheduledInspection = Schedule["inspections"][number];

/** Crews listed on a job. They count as booked for its work dates that have no crew picked. */
export async function jobCrewIds(companyId: string, jobId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("job_crews").select("crew_id").eq("company_id", companyId).eq("job_id", jobId);
  if (error) throw new Error(`Could not load the job's crews: ${error.message}`);
  return data.map((c) => c.crew_id);
}

/** Sentences for other work these crews already have in this range. */
export async function crewBookingWarnings(
  companyId: string,
  crewIds: string[],
  range: { jobId: string; start: string; end: string; visitId?: string },
): Promise<string[]> {
  if (crewIds.length === 0) return [];
  const supabase = await createClient();
  const { data: crews, error } = await supabase
    .from("crews")
    .select("id, name")
    .eq("company_id", companyId)
    .in("id", crewIds)
    .order("name");
  if (error) throw new Error(`Could not check the crew's schedule: ${error.message}`);
  const warnings = await Promise.all(
    crews.map(async (crew) => {
      const { data, error } = await supabase.rpc("crew_bookings", {
        p_crew_id: crew.id,
        p_start: range.start,
        p_end: range.end,
        p_job_id: range.jobId,
        ...(range.visitId ? { p_except_visit_id: range.visitId } : {}),
      });
      if (error) throw new Error(`Could not check the crew's schedule: ${error.message}`);
      return data.map((b) => bookingWarning(crew.name, b));
    }),
  );
  return warnings.flat();
}

/** Signed (or Scheduled) jobs with no work dates, oldest first. */
export async function listJobsNeedingDates(companyId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("id, title, contacts(display_name), job_stages!inner(system_key), job_visits(id), job_crews(crew_id)")
    .eq("company_id", companyId)
    .in("job_stages.system_key", ["signed", "scheduled"])
    .is("job_visits", null)
    .order("created_at")
    .limit(100);
  if (error) throw new Error(`Could not load jobs that need dates: ${error.message}`);
  return data.map((j) => ({
    id: j.id,
    title: j.title,
    customer: j.contacts?.display_name ?? null,
    // With one crew on the job, it's almost certainly the one to schedule.
    crewId: j.job_crews.length === 1 ? j.job_crews[0].crew_id : null,
  }));
}
export type JobNeedingDates = Awaited<ReturnType<typeof listJobsNeedingDates>>[number];

/** One job's visits (soonest first) and inspection dates. */
export async function getJobSchedule(companyId: string, jobId: string) {
  const supabase = await createClient();
  const [visits, inspection] = await Promise.all([
    supabase
      .from("job_visits")
      .select("id, crew_id, start_date, end_date, arrival_time, notes, updated_at")
      .eq("company_id", companyId)
      .eq("job_id", jobId)
      .order("start_date")
      .order("arrival_time", { nullsFirst: false }),
    supabase
      .from("job_inspections")
      .select("customer_date, final_date, final_time, inspector_user_id")
      .eq("company_id", companyId)
      .eq("job_id", jobId)
      .maybeSingle(),
  ]);
  const error = visits.error ?? inspection.error;
  if (error) throw new Error(`Could not load the job's schedule: ${error.message}`);
  return {
    visits: (visits.data ?? []).map((v) => ({
      id: v.id,
      crewId: v.crew_id,
      startDate: v.start_date,
      endDate: v.end_date,
      arrivalTime: v.arrival_time?.slice(0, 5) ?? null,
      notes: v.notes,
      updatedAt: v.updated_at,
    })),
    inspection: {
      customerDate: inspection.data?.customer_date ?? null,
      finalDate: inspection.data?.final_date ?? null,
      finalTime: inspection.data?.final_time?.slice(0, 5) ?? null,
      inspectorUserId: inspection.data?.inspector_user_id ?? null,
    },
  };
}
export type JobSchedule = Awaited<ReturnType<typeof getJobSchedule>>;
export type JobVisit = JobSchedule["visits"][number];

/** This company's wording for the two texts, or the starting wording. */
export async function getTextWording(companyId: string): Promise<Record<TextAudience, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").select("leader_text, crew_text").eq("id", companyId).single();
  if (error) throw new Error(`Could not load the text wording: ${error.message}`);
  return { leaders: data.leader_text ?? DEFAULT_TEXTS.leaders, crew: data.crew_text ?? DEFAULT_TEXTS.crew };
}

type OpenedTexts = Record<string, Partial<Record<TextAudience, OpenedText>>>;

/** Who last opened each visit's texts, by visit id. `names`: teammates by user id. */
export async function getOpenedTexts(
  companyId: string,
  visits: { id: string; updatedAt: string }[],
  names: Record<string, string>,
): Promise<OpenedTexts> {
  if (visits.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visit_texts")
    .select("visit_id, audience, opened_by, opened_at")
    .eq("company_id", companyId)
    .in("visit_id", visits.map((v) => v.id))
    .order("opened_at"); // the last one wins
  if (error) throw new Error(`Could not load opened texts: ${error.message}`);
  const changedAt = new Map(visits.map((v) => [v.id, Date.parse(v.updatedAt)]));
  const opened: OpenedTexts = {};
  for (const t of data) {
    (opened[t.visit_id] ??= {})[t.audience as TextAudience] = {
      by: (t.opened_by && names[t.opened_by]) || "someone",
      at: t.opened_at,
      stale: (changedAt.get(t.visit_id) ?? 0) > Date.parse(t.opened_at),
    };
  }
  return opened;
}

/** The first work day of each of these jobs. */
export async function jobStartDates(companyId: string, jobIds: string[]): Promise<Record<string, string>> {
  if (jobIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_visits")
    .select("job_id, start_date")
    .eq("company_id", companyId)
    .in("job_id", jobIds)
    .order("start_date", { ascending: false }); // the earliest one wins
  if (error) throw new Error(`Could not load start dates: ${error.message}`);
  return Object.fromEntries(data.map((v) => [v.job_id, v.start_date]));
}

/** The crews I'm on and the jobs I'm assigned to myself, to pick out my own schedule. */
export async function myScheduleKeys(companyId: string, userId: string) {
  const supabase = await createClient();
  const [crews, jobs] = await Promise.all([
    supabase.from("crew_members").select("crew_id").eq("company_id", companyId).eq("user_id", userId),
    supabase.from("job_assignments").select("job_id").eq("company_id", companyId).eq("user_id", userId),
  ]);
  const error = crews.error ?? jobs.error;
  if (error) throw new Error(`Could not load your schedule: ${error.message}`);
  return {
    crewIds: new Set((crews.data ?? []).map((c) => c.crew_id)),
    jobIds: new Set((jobs.data ?? []).map((j) => j.job_id)),
  };
}
