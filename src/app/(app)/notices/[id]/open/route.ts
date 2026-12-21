import { redirect } from "next/navigation";

import { noticeTarget } from "@/lib/notices/open";

/** Where a phone notice leads when tapped: marks it read, then opens its job. */
export async function GET(_request: Request, { params }: RouteContext<"/notices/[id]/open">) {
  const { id } = await params;
  redirect(await noticeTarget(id));
}
