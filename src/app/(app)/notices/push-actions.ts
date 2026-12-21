"use server";

import { z } from "zod";

import { requireMembership } from "@/lib/auth/session";
import { deviceSchema, pushConfig, pushToDevices, type Device } from "@/lib/push/send";
import { createClient } from "@/lib/supabase/server";

type Result = { error: string } | undefined;

const FAILED = { error: "Couldn't save. Please try again." };

/** Saves this device for my phone notices. The same device saved again replaces the old one. */
export async function savePushDevice(input: Device, device: string): Promise<Result> {
  const { membership } = await requireMembership();
  const parsed = deviceSchema.safeParse(input);
  if (!parsed.success) return { error: "This browser gave an address we can't use." };

  const supabase = await createClient();
  const { endpoint, keys } = parsed.data;
  // Remove first: a device signed in as someone else before belongs to them, and RLS hides it.
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    company_id: membership.companyId,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    device: device.slice(0, 100) || null,
  });
  if (error?.code === "23505") {
    return { error: "This device gets phone notices for another person. Ask them to turn theirs off first." };
  }
  return error ? FAILED : undefined;
}

/** Stops phone notices on this device. */
export async function removePushDevice(endpoint: string): Promise<Result> {
  await requireMembership();
  if (!z.string().max(1000).safeParse(endpoint).success) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return error ? FAILED : undefined;
}

/** Sends a test notice to this device, if it's one of mine. */
export async function sendTestPush(endpoint: string): Promise<Result> {
  await requireMembership();
  const config = pushConfig();
  if (!config) return { error: "Phone notices aren't set up for this app yet." };
  const supabase = await createClient();
  const { data } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (!data) return { error: "Turn on phone notices on this device first." };

  const { sent, gone } = await pushToDevices(
    [{ endpoint: data.endpoint, keys: { p256dh: data.p256dh, auth: data.auth } }],
    { title: "ContractorCRM", body: "Test notice: phone notices are working on this device.", url: "/notices" },
    config,
  );
  if (gone.length) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    return { error: "This device stopped accepting notices. Turn phone notices on again." };
  }
  return sent ? undefined : { error: "Couldn't reach this device. Please try again." };
}
