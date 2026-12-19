"use server";

import { z } from "zod";

import { isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { MAX_REMINDERS } from "@/lib/crews/reminders";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { crewReminderSchema, timeZoneSchema, type CrewReminderInput } from "@/lib/validation/crew";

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

async function updateCompany(values: { time_zone?: string; worker_leaders_allowed?: boolean }): Promise<Result> {
  const companyId = await adminCompany();
  if (!companyId) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update(values).eq("id", companyId).select("id");
  if (error || !data.length) return FAILED;
  revalidateApp();
}
