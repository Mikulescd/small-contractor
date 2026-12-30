"use server";

import { z } from "zod";

import { isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { MAX_REMINDERS } from "@/lib/crews/reminders";
import { isNoticeKind, withKind } from "@/lib/notices/kinds";
import { revalidateApp } from "@/lib/revalidate";
import { DEFAULT_TEXTS, type TextAudience } from "@/lib/schedule/texts";
import { createClient } from "@/lib/supabase/server";
import { crewReminderSchema, textWordingSchema, timeZoneSchema, type CrewReminderInput } from "@/lib/validation/crew";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "Only owners and admins can change crew settings." };
const FAILED = { error: "Couldn't save. Please try again." };

/** Owners and admins (RLS enforces it too). */
async function adminCompany() {
  const { membership } = await requireMembership();
  return isAdminRole(membership.role) ? membership.companyId : null;
}

export async function addCrewReminder(input: CrewReminderInput): Promise<Result> {
  const companyId = await adminCompany();
  if (!companyId) return NOT_ALLOWED;
  const parsed = crewReminderSchema.safeParse(input);
  if (!parsed.success) return { error: "Choose a day and a time." };

  const supabase = await createClient();
  const { count } = await supabase
    .from("crew_reminders")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId);
  if ((count ?? 0) >= MAX_REMINDERS) return { error: `You can have up to ${MAX_REMINDERS} reminders.` };

  const { error } = await supabase
    .from("crew_reminders")
    .insert({ company_id: companyId, days_before: parsed.data.daysBefore, send_time: parsed.data.time });
  if (error) return error.code === "23505" ? { error: "You already have that reminder." } : FAILED;
  revalidateApp();
}

export async function removeCrewReminder(reminderId: string): Promise<Result> {
  const companyId = await adminCompany();
  if (!companyId || !z.uuid().safeParse(reminderId).success) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("crew_reminders").delete().eq("company_id", companyId).eq("id", reminderId);
  if (error) return FAILED;
  revalidateApp();
}

export async function setTimeZone(timeZone: string): Promise<Result> {
  const parsed = timeZoneSchema.safeParse(timeZone);
  if (!parsed.success) return { error: "Choose a time zone." };
  return updateCompany({ time_zone: parsed.data });
}

/** Switching this off also removes current leaders who don't log in (database trigger). */
export async function setWorkerLeadersAllowed(allowed: boolean): Promise<Result> {
  if (typeof allowed !== "boolean") return FAILED;
  return updateCompany({ worker_leaders_allowed: allowed });
}

/** Keeps crew users from seeing jobs' estimated value (migration 0029). */
export async function setCrewHideJobValue(hide: boolean): Promise<Result> {
  if (typeof hide !== "boolean") return FAILED;
  return updateCompany({ crew_hide_job_value: hide });
}

/** Saving the starting wording clears the company's own, so later improvements to it still apply. */
export async function saveTextWording(audience: TextAudience, text: string): Promise<Result> {
  if (audience !== "leaders" && audience !== "crew") return FAILED;
  const parsed = textWordingSchema.safeParse(text);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const value = parsed.data === DEFAULT_TEXTS[audience] ? null : parsed.data;
  return updateCompany(audience === "leaders" ? { leader_text: value } : { crew_text: value });
}

/** Turns one kind of phone notice on or off for the company. */
export async function setPushKind(kind: string, on: boolean): Promise<Result> {
  const companyId = await adminCompany();
  if (!companyId) return NOT_ALLOWED;
  if (!isNoticeKind(kind) || typeof on !== "boolean") return FAILED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").select("push_kinds").eq("id", companyId).single();
  if (error) return FAILED;
  return updateCompany({ push_kinds: withKind(data.push_kinds.filter(isNoticeKind), kind, on) });
}

type CompanyValues = {
  push_kinds?: string[];
  time_zone?: string;
  worker_leaders_allowed?: boolean;
  crew_hide_job_value?: boolean;
  leader_text?: string | null;
  crew_text?: string | null;
};

async function updateCompany(values: CompanyValues): Promise<Result> {
  const companyId = await adminCompany();
  if (!companyId) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update(values).eq("id", companyId).select("id");
  if (error || !data.length) return FAILED;
  revalidateApp();
}
