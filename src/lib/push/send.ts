import "server-only";

import { sendNotification, WebPushError } from "web-push";
import { z } from "zod";

/** A device's push address and keys, as the browser gives them (PushSubscription.toJSON()). */
export const deviceSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type Device = z.infer<typeof deviceSchema>;

/** What the phone shows. No job name, customer or address: anyone near the phone can read it. */
export type PushMessage = { title: string; body: string; url: string; tag?: string };

type PushConfig = { publicKey: string; privateKey: string; subject: string };

/** VAPID keys from the environment, or null if phone notices aren't set up. */
export function pushConfig(): PushConfig | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  // The push services want a way to reach whoever sends. The site's own address will do.
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return { publicKey, privateKey, subject: host ? `https://${host}` : "https://contractorcrm.example" };
}

/**
 * Sends one message to each device. Returns the devices the push service says are gone
 * (uninstalled, or notices turned off on the phone), so they can be removed.
 */
export async function pushToDevices(devices: Device[], message: PushMessage, config: PushConfig) {
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    devices.map(async (device) => {
      try {
        await sendNotification(device, JSON.stringify(message), {
          vapidDetails: config,
          TTL: 60 * 60 * 24, // a phone that's off for a day doesn't get stale reminders
          urgency: "high",
          timeout: 8000,
        });
        sent += 1;
      } catch (error) {
        if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
          gone.push(device.endpoint);
        }
      }
    }),
  );
  return { sent, gone };
}
