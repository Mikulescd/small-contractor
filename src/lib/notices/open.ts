import "server-only";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Marks my notice read and returns where it leads: its job, at the work visit if there is one,
 * the Team page for a notice about a sales rep's tier, or the agreement it's about.
 * If I can no longer open the job (or it isn't my notice), back to Notices.
 */
export async function noticeTarget(noticeId: string): Promise<string> {
  const { membership } = await requireMembership();
  if (!z.uuid().safeParse(noticeId).success) return "/notices";
  const supabase = await createClient();
  const { data: notice } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", noticeId)
    .eq("company_id", membership.companyId)
    .select("kind, job_id, visit_id, agreement_id")
    .maybeSingle();
  if (!notice) return "/notices";
  if (notice.kind === "choose_tier") return "/team";
  if (notice.agreement_id) return `/agreements/${notice.agreement_id}`;
  if (!notice.job_id) return "/notices";

  const { data: job } = await supabase.from("jobs").select("id").eq("id", notice.job_id).maybeSingle();
  if (!job) return "/notices?gone=1";
  return `/jobs/${job.id}${notice.visit_id ? `#visit-${notice.visit_id}` : "#schedule"}`;
}
