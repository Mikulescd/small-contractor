import "server-only";

import { notFound } from "next/navigation";

import { requireMembership } from "@/lib/auth/session";
import { contactSearchPattern } from "@/lib/contacts/format";
import { createClient } from "@/lib/supabase/server";

import { JOB_TYPES, type JobType } from "./constants";

export const JOB_LIST_LIMIT = 300;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type JobFilters = {
  q?: string;
  stage?: string;
  type?: string;
  owner?: string; // user id, or "none"
  kind?: string; // "insurance" | "retail"
};

/** Reads filters from the URL, dropping anything malformed. */
export function parseJobFilters(sp: Record<string, string | string[] | undefined>): JobFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const stage = get("stage");
  const type = get("type");
  const owner = get("owner");
  const kind = get("kind");
  return {
    q: get("q") || undefined,
    stage: UUID_RE.test(stage) ? stage : undefined,
    type: (JOB_TYPES as readonly string[]).includes(type) ? (type as JobType) : undefined,
    owner: owner === "none" || UUID_RE.test(owner) ? owner : undefined,
    kind: kind === "insurance" || kind === "retail" ? kind : undefined,
  };
}

/** The company's pipeline stages in board order (archived ones last, flagged). */
export async function listStages() {
  const { membership } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_stages")
    .select("id, name, position, system_key, is_archived")
    .eq("company_id", membership.companyId)
    .order("is_archived")
    .order("position");
  if (error) throw new Error(`Could not load stages: ${error.message}`);
  return data;
}

/** Team members, for "sales rep" and crew assignment pickers. */
export async function listMembers() {
  const { membership } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("user_id, full_name, role, phone, email")
    .eq("company_id", membership.companyId)
    .order("full_name");
  if (error) throw new Error(`Could not load team: ${error.message}`);
  return data.map((m) => ({
    userId: m.user_id,
    name: m.full_name ?? "Unnamed member",
    fullName: m.full_name,
    role: m.role,
    phone: m.phone,
    email: m.email,
  }));
}

/**
 * The estimated value is kept in job_values (migration 0029), which hides it from crew users when
 * the company turns that on: they get no row, so the value reads as empty.
 */
type ValueRow = { estimated_value_cents: number | null; upgrades_cents?: number | null };
function withValue<T extends { job_values: ValueRow[] | ValueRow | null }>(
  row: T,
): Omit<T, "job_values"> & { estimated_value_cents: number | null; upgrades_cents: number | null } {
  const { job_values, ...job } = row;
  // One row at most (job_id is its key); the API may hand it back as a list.
  const value = Array.isArray(job_values) ? job_values[0] : job_values;
  return { ...job, estimated_value_cents: value?.estimated_value_cents ?? null, upgrades_cents: value?.upgrades_cents ?? null };
}

const JOB_CARD_COLUMNS =
  "id, title, job_type, is_insurance, job_values(estimated_value_cents), stage_id, owner_user_id, updated_at, contact_id, contacts(display_name), properties(street, city), job_crews(crews(name))";

export async function listJobs(filters: JobFilters = {}) {
  const { membership } = await requireMembership();
  const supabase = await createClient();

  let request = supabase
    .from("jobs")
    .select(JOB_CARD_COLUMNS)
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(JOB_LIST_LIMIT);

  if (filters.stage) request = request.eq("stage_id", filters.stage);
  if (filters.type) request = request.eq("job_type", filters.type);
  if (filters.owner === "none") request = request.is("owner_user_id", null);
  else if (filters.owner) request = request.eq("owner_user_id", filters.owner);
  if (filters.kind) request = request.eq("is_insurance", filters.kind === "insurance");

  if (filters.q) {
    // Match the job title, or any contact whose name/phone/email matches.
    // Characters that are special in PostgREST filter syntax are dropped from the term.
    const term = filters.q.replace(/[,()"\\]/g, " ").trim();
    const pattern = contactSearchPattern(term);
    if (pattern) {
      const { data: contacts } = await supabase
        .from("contacts")
        .select("id")
        .eq("company_id", membership.companyId)
        .ilike("search_text", pattern)
        .limit(200);
      const titlePattern = `%${term.toLowerCase().replace(/[%_]/g, (c) => `\\${c}`)}%`;
      const ids = (contacts ?? []).map((c) => c.id);
      request = ids.length
        ? request.or(`title.ilike.${titlePattern},contact_id.in.(${ids.join(",")})`)
        : request.ilike("title", titlePattern);
    }
  }

  const { data, error } = await request;
  if (error) throw new Error(`Could not load jobs: ${error.message}`);
  return data.map((row) => withValue(row));
}
export type JobCard = Awaited<ReturnType<typeof listJobs>>[number];

/** Jobs for one contact (contact page). */
export async function listJobsForContact(contactId: string) {
  const { membership } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("id, title, stage_id, job_values(estimated_value_cents), job_stages(name)")
    .eq("company_id", membership.companyId)
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load jobs: ${error.message}`);
  return data.map((row) => withValue(row));
}

/** Full job for the detail page, or 404 (also for other companies' or unassigned crew jobs). */
export async function getJob(id: string) {
  if (!UUID_RE.test(id)) notFound();
  const { membership } = await requireMembership();
  const supabase = await createClient();

  const [job, assignments, crews, activity, seesValue] = await Promise.all([
    supabase
      .from("jobs")
      .select(
        "*, job_values(estimated_value_cents, upgrades_cents), contacts(id, display_name, phone, email), properties(id, street, city, state, zip), job_stages(id, name, system_key)",
      )
      .eq("company_id", membership.companyId)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("job_assignments").select("user_id").eq("company_id", membership.companyId).eq("job_id", id),
    supabase.from("job_crews").select("crew_id").eq("company_id", membership.companyId).eq("job_id", id),
    supabase
      .from("job_activity")
      .select("id, kind, body, data, user_id, created_at")
      .eq("company_id", membership.companyId)
      .eq("job_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("can_see_job_value", { p_company_id: membership.companyId }),
  ]);

  if (job.error) throw new Error(`Could not load job: ${job.error.message}`);
  if (!job.data) notFound();
  return {
    job: withValue(job.data),
    /** Crew users don't see job values when the company hides them (Crew settings). */
    seesValue: seesValue.data !== false,
    assignedUserIds: (assignments.data ?? []).map((a) => a.user_id),
    assignedCrewIds: (crews.data ?? []).map((c) => c.crew_id),
    activity: activity.data ?? [],
  };
}
