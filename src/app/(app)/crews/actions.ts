"use server";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { findTeammateWith, parsePersonKey } from "@/lib/crews/people";
import { canManageCrews } from "@/lib/crews/queries";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { crewNameSchema, crewWorkerSchema, type CrewNameInput, type CrewWorkerInput } from "@/lib/validation/crew";

export type CrewActionResult = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to do that." };
const FAILED = { error: "Couldn't save. Please try again." };
const NAME_TAKEN = { error: "You already have a crew with that name." };

/** My company id, if I may manage crews and every id is well formed. */
async function managerCompany(...ids: string[]) {
  const { membership } = await requireMembership();
  if (!ids.every((id) => z.uuid().safeParse(id).success)) return null;
  return (await canManageCrews(membership)) ? membership.companyId : null;
}

export async function createCrew(input: CrewNameInput): Promise<CrewActionResult> {
  const companyId = await managerCompany();
  if (!companyId) return NOT_ALLOWED;
  const parsed = crewNameSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the crew name." };

  const supabase = await createClient();
  const { error } = await supabase.from("crews").insert({ company_id: companyId, name: parsed.data.name });
  if (error) return error.code === "23505" ? NAME_TAKEN : FAILED;
  revalidateApp();
}

async function updateCrew(
  crewId: string,
  values: { name?: string; leader_user_id?: string | null; leader_worker_id?: string | null; archived_at?: string | null },
): Promise<CrewActionResult> {
  const companyId = await managerCompany(crewId);
  if (!companyId) return NOT_ALLOWED;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("crews")
    .update(values)
    .eq("company_id", companyId)
    .eq("id", crewId)
    .select("id");
  if (error?.code === "23505") return NAME_TAKEN;
  // P0001 = crews_leader_guard (the Crew settings switch is off).
  if (error?.code === "P0001") return { error: "People without a login can't be crew leaders." };
  if (error || !data?.length) return FAILED;
  revalidateApp();
}

export async function renameCrew(crewId: string, input: CrewNameInput): Promise<CrewActionResult> {
  const parsed = crewNameSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the crew name." };
  return updateCrew(crewId, { name: parsed.data.name });
}

/** Null = no leader. The database refuses a leader who isn't on the crew. */
export async function setCrewLeader(crewId: string, personKey: string | null): Promise<CrewActionResult> {
  const person = personKey === null ? null : parsePersonKey(personKey);
  if (personKey !== null && !person) return NOT_ALLOWED;
  return updateCrew(crewId, {
    leader_user_id: person?.kind === "user" ? person.id : null,
    leader_worker_id: person?.kind === "worker" ? person.id : null,
  });
}

/** Retired crews keep the jobs they're on but can't be put on new ones. */
export async function setCrewRetired(crewId: string, retired: boolean): Promise<CrewActionResult> {
  return updateCrew(crewId, { archived_at: retired ? new Date().toISOString() : null });
}

export async function addCrewMember(crewId: string, personKey: string): Promise<CrewActionResult> {
  const person = parsePersonKey(personKey);
  const companyId = await managerCompany(crewId);
  if (!companyId || !person) return NOT_ALLOWED;
  const supabase = await createClient();
  const row = { company_id: companyId, crew_id: crewId };
  const { error } =
    person.kind === "user"
      ? await supabase.from("crew_members").insert({ ...row, user_id: person.id })
      : await supabase.from("crew_worker_members").insert({ ...row, worker_id: person.id });
  // 23505 = already on the crew; treat as success.
  if (error && error.code !== "23505") return FAILED;
  revalidateApp();
}

export async function removeCrewMember(crewId: string, personKey: string): Promise<CrewActionResult> {
  const person = parsePersonKey(personKey);
  const companyId = await managerCompany(crewId);
  if (!companyId || !person) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } =
    person.kind === "user"
      ? await supabase
          .from("crew_members")
          .delete()
          .eq("company_id", companyId)
          .eq("crew_id", crewId)
          .eq("user_id", person.id)
      : await supabase
          .from("crew_worker_members")
          .delete()
          .eq("company_id", companyId)
          .eq("crew_id", crewId)
          .eq("worker_id", person.id);
  if (error) return FAILED;
  revalidateApp();
}

/**
 * Adds someone who doesn't log in, or updates the one with this id. Refuses a phone or email that
 * belongs to a teammate, and says which field it was.
 */
export async function saveCrewWorker(
  input: CrewWorkerInput,
  workerId?: string,
): Promise<{ error: string; field?: "phone" | "email" } | undefined> {
  const companyId = await managerCompany(...(workerId === undefined ? [] : [workerId]));
  if (!companyId) return NOT_ALLOWED;
  const parsed = crewWorkerSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };

  const { name, phone, email } = parsed.data;
  const values = { name, phone: phone || null, email: email || null };
  const supabase = await createClient();
  const { data: members, error: membersError } = await supabase
    .from("memberships")
    .select("full_name, phone, email")
    .eq("company_id", companyId);
  if (membersError) return FAILED;
  const taken = findTeammateWith(members, { phone, email });
  if (taken) {
    const who = taken.member.full_name || taken.member.email || "someone";
    const what = taken.field === "phone" ? "phone number" : "email";
    return { field: taken.field, error: `This ${what} belongs to ${who}, who is already on your team.` };
  }

  const { data, error } = await (workerId === undefined
    ? supabase.from("crew_workers").insert({ ...values, company_id: companyId }).select("id")
    : supabase.from("crew_workers").update(values).eq("company_id", companyId).eq("id", workerId).select("id"));
  if (error || !data?.length) return FAILED;
  revalidateApp();
}

/** Deletes their details and takes them off every crew. */
export async function deleteCrewWorker(workerId: string): Promise<CrewActionResult> {
  const companyId = await managerCompany(workerId);
  if (!companyId) return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("crew_workers").delete().eq("company_id", companyId).eq("id", workerId);
  if (error) return FAILED;
  revalidateApp();
}
