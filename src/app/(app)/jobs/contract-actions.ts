"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { setJobMoney } from "@/lib/jobs/money";
import { parseMoneyToCents } from "@/lib/money";
import { listScopeItems } from "@/lib/scope/queries";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { nullIfEmpty } from "@/lib/validation/contact";
import { contractDetailsSchema, type ContractDetailsInput } from "@/lib/validation/contract";

type Result = { error: string } | undefined;

const NOT_ALLOWED = { error: "You don't have permission to change this job." };
const FAILED = { error: "Couldn't save. Please try again." };

/**
 * Saves a job's contract details, its scope and the upgrades amount. Staff who can see the job
 * (RLS checks the job too). Answers an item doesn't ask for are dropped, not refused.
 */
export async function saveContractDetails(jobId: string, input: ContractDetailsInput): Promise<Result> {
  const me = await requireMembership();
  if (!isStaffRole(me.membership.role) || !z.uuid().safeParse(jobId).success) return NOT_ALLOWED;
  const parsed = contractDetailsSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };
  const v = parsed.data;
  const companyId = me.membership.companyId;
  const supabase = await createClient();

  const { data: job } = await supabase
    .from("jobs")
    .select("id, is_insurance")
    .eq("company_id", companyId)
    .eq("id", jobId)
    .maybeSingle();
  if (!job) return NOT_ALLOWED;

  const { error } = await supabase.from("job_contracts").upsert(
    {
      job_id: jobId,
      company_id: companyId,
      owner2_name: nullIfEmpty(v.owner2Name),
      owner2_phone: v.owner2Name ? nullIfEmpty(v.owner2Phone) : null,
      owner2_email: v.owner2Name ? nullIfEmpty(v.owner2Email) : null,
      deductible_timing: job.is_insurance ? v.deductibleTiming || null : null,
      notes: nullIfEmpty(v.notes),
      exclusions: nullIfEmpty(v.exclusions),
      estimated_start: nullIfEmpty(v.estimatedStart),
      estimated_completion: nullIfEmpty(v.estimatedCompletion),
    },
    { onConflict: "job_id" },
  );
  if (error) return FAILED;

  // Scope: keep only what's picked, with answers that fit each item.
  const items = new Map((await listScopeItems(companyId)).map((i) => [i.id, i]));
  const picked = v.scope.filter((s) => s.picked && items.has(s.itemId));
  const { data: existing } = await supabase.from("job_scope").select("item_id").eq("company_id", companyId).eq("job_id", jobId);
  const had = new Set((existing ?? []).map((r) => r.item_id));
  const rows = picked
    // A retired item can stay on a job that has it, but can't be added.
    .filter((s) => !items.get(s.itemId)!.retired || had.has(s.itemId))
    .map((s) => {
      const item = items.get(s.itemId)!;
      return {
        job_id: jobId,
        item_id: s.itemId,
        company_id: companyId,
        choice: item.choices.includes(s.choice) ? s.choice : null,
        amount: item.numberLabel && s.amount ? Number(s.amount) : null,
        detail: item.textLabel ? nullIfEmpty(s.detail) : null,
      };
    });
  const keep = new Set(rows.map((r) => r.item_id));
  const drop = [...had].filter((id) => !keep.has(id));
  if (drop.length) {
    const removed = await supabase.from("job_scope").delete().eq("company_id", companyId).eq("job_id", jobId).in("item_id", drop);
    if (removed.error) return FAILED;
  }
  if (rows.length) {
    const saved = await supabase.from("job_scope").upsert(rows, { onConflict: "job_id,item_id" });
    if (saved.error) return FAILED;
  }

  const moneyError = await setJobMoney(supabase, companyId, jobId, { upgrades_cents: parseMoneyToCents(v.upgrades) ?? null });
  if (moneyError) return FAILED;

  revalidateApp();
  redirect(`/jobs/${jobId}#contract-details`);
}
