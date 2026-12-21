import { timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { deviceSchema, pushConfig, pushToDevices } from "@/lib/push/send";

/**
 * Called by the database (0024) for each new notice, with the shared secret. It sends the
 * notice to the person's devices and replies with the ones that are gone, which the database
 * removes. It reads nothing from the database itself.
 */
const requestSchema = z.object({
  notice: z.object({ id: z.uuid(), kind: z.string().max(40), body: z.string().min(1).max(500) }),
  subscriptions: z.array(deviceSchema).min(1).max(50),
});

function authorized(header: string | null) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const config = pushConfig();
  if (!config) return Response.json({ error: "Phone notices aren't set up" }, { status: 503 });

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const { notice, subscriptions } = parsed.data;
  const { gone } = await pushToDevices(
    subscriptions,
    { title: "ContractorCRM", body: notice.body, url: `/notices/${notice.id}/open`, tag: notice.id },
    config,
  );
  // The database looks for replies that start with {"gone":[ (0024).
  return Response.json({ gone });
}
