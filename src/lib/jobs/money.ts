import "server-only";

import type { createClient } from "@/lib/supabase/server";

/**
 * Sets one of a job's amounts in job_values, keeping the other. The row only exists while at
 * least one amount is set (the table refuses an empty row).
 */
export async function setJobMoney(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  jobId: string,
  change: { estimated_value_cents: number | null } | { upgrades_cents: number | null },
) {
  const value = Object.values(change)[0];
  if (value !== null) {
    const { error } = await supabase
      .from("job_values")
      .upsert({ job_id: jobId, company_id: companyId, ...change }, { onConflict: "job_id" });
    return error;
  }
  const other = "upgrades_cents" in change ? "estimated_value_cents" : "upgrades_cents";
  // Nothing left: remove the row. Otherwise just clear this amount.
  const removed = await supabase
    .from("job_values")
    .delete()
    .eq("company_id", companyId)
    .eq("job_id", jobId)
    .is(other, null);
  if (removed.error) return removed.error;
  const { error } = await supabase.from("job_values").update(change).eq("company_id", companyId).eq("job_id", jobId);
  return error;
}
