"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

/** Marks the notice read and opens its job. If I can no longer open the job, stays on Notices. */
export async function openNotice(noticeId: string) {
  const { membership } = await requireMembership();
  if (!z.uuid().safeParse(noticeId).success) redirect("/notices");
  const supabase = await createClient();
  const { data: notice } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", noticeId)
    .eq("company_id", membership.companyId)
    .select("job_id, visit_id")
    .maybeSingle();
  revalidateApp();
  if (!notice) redirect("/notices");

  const { data: job } = await supabase.from("jobs").select("id").eq("id", notice.job_id).maybeSingle();
  if (!job) redirect("/notices?gone=1");
  redirect(`/jobs/${job.id}${notice.visit_id ? `#visit-${notice.visit_id}` : "#schedule"}`);
}

export async function markAllNoticesRead() {
  const { membership } = await requireMembership();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("company_id", membership.companyId)
    .is("read_at", null);
  revalidateApp();
}
