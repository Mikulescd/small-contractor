"use server";

import { redirect } from "next/navigation";

import { requireMembership } from "@/lib/auth/session";
import { noticeTarget } from "@/lib/notices/open";
import { revalidateApp } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

/** Marks the notice read and opens its job. If I can no longer open the job, stays on Notices. */
export async function openNotice(noticeId: string) {
  const target = await noticeTarget(noticeId);
  revalidateApp();
  redirect(target);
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
