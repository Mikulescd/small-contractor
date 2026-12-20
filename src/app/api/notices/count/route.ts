import { getCurrentMembership } from "@/lib/auth/session";
import { unreadNoticeCount } from "@/lib/notices/queries";

/** Unread notice count for the nav badge. Signed out or no company = 0. */
export async function GET() {
  const membership = await getCurrentMembership();
  const count = membership ? await unreadNoticeCount(membership.companyId).catch(() => 0) : 0;
  return Response.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
