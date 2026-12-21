import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { NoticeKind } from "./kinds";

export type Notice = {
  id: string;
  /** Null for notices about a person rather than a job. */
  jobId: string | null;
  visitId: string | null;
  kind: NoticeKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
};

/** My latest notices in this company, newest first. RLS limits them to my own. */
export async function getNotices(companyId: string, limit = 100): Promise<Notice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, job_id, visit_id, kind, title, body, created_at, read_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map((n) => ({
    id: n.id,
    jobId: n.job_id,
    visitId: n.visit_id,
    kind: n.kind as NoticeKind,
    title: n.title,
    body: n.body,
    createdAt: n.created_at,
    read: n.read_at !== null,
  }));
}

/** How many of my notices in this company are unread. */
export async function unreadNoticeCount(companyId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}
