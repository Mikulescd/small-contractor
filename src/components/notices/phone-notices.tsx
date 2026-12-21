"use client";

import { useEffect, useState, useTransition } from "react";

import { removePushDevice, savePushDevice, sendTestPush } from "@/app/(app)/notices/push-actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";

type State =
  | "checking"
  | "not-set-up" // no VAPID key in this deployment
  | "unsupported"
  | "add-to-home-screen" // iPhone/iPad in Safari: Apple only allows notices from the Home Screen app
  | "blocked"
  | "off"
  | "on";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function isAppleMobile() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function isHomeScreenApp() {
  return window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows computer";
  if (/Macintosh/.test(ua)) return "Mac";
  return "This device";
}

function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.register("/sw.js");
  return { registration, subscription: await registration.pushManager.getSubscription() };
}

/** Turn phone notices on or off for this device, with the iPhone Home Screen steps when needed. */
export function PhoneNotices() {
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    async function check(): Promise<State> {
      if (!PUBLIC_KEY) return "not-set-up";
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return isAppleMobile() && !isHomeScreenApp() ? "add-to-home-screen" : "unsupported";
      if (Notification.permission === "denied") return "blocked";
      const { subscription } = await currentSubscription();
      return subscription && Notification.permission === "granted" ? "on" : "off";
    }
    check()
      .catch((): State => "unsupported")
      .then((next) => !cancelled && setState(next));
    return () => {
      cancelled = true;
    };
  }, []);

  function turnOn() {
    setMessage(null);
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "blocked" : "off");
          return;
        }
        const { registration, subscription: old } = await currentSubscription();
        const subscription =
          old ??
          (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY!) }));
        const json = subscription.toJSON();
        const result = await savePushDevice(
          { endpoint: json.endpoint ?? "", keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } },
          deviceName(),
        );
        if (result) {
          setMessage({ tone: "error", text: result.error });
          return;
        }
        setState("on");
        setMessage({ tone: "success", text: "Phone notices are on for this device." });
      } catch {
        setMessage({ tone: "error", text: "Couldn't turn on phone notices. Please try again." });
      }
    });
  }

  function turnOff() {
    setMessage(null);
    startTransition(async () => {
      const { subscription } = await currentSubscription();
      if (subscription) {
        await removePushDevice(subscription.endpoint);
        await subscription.unsubscribe().catch(() => undefined);
      }
      setState("off");
      setMessage({ tone: "success", text: "Phone notices are off for this device." });
    });
  }

  function test() {
    setMessage(null);
    startTransition(async () => {
      const { subscription } = await currentSubscription();
      const result = subscription ? await sendTestPush(subscription.endpoint) : { error: "Turn on phone notices first." };
      setMessage(result ? { tone: "error", text: result.error } : { tone: "success", text: "Test notice sent." });
    });
  }

  if (state === "checking" || state === "not-set-up") return null;

  return (
    <section aria-labelledby="phone-notices-heading" className="grid grid-cols-1 gap-3 rounded-xl border p-4">
      <h2 id="phone-notices-heading" className="font-semibold">
        Phone notices
      </h2>
      {state === "add-to-home-screen" ? (
        <div className="grid gap-2 text-sm">
          <p>To get notices on this iPhone or iPad, add ContractorCRM to your Home Screen first:</p>
          <ol className="grid list-decimal gap-1 pl-5">
            <li>Tap the Share button at the bottom of Safari (the square with an arrow).</li>
            <li>Tap Add to Home Screen, then Add.</li>
            <li>Open ContractorCRM from your Home Screen and come back to Notices.</li>
          </ol>
        </div>
      ) : state === "unsupported" ? (
        <p className="text-sm text-muted-foreground">This browser can&apos;t show phone notices. Try Chrome, Edge or Safari.</p>
      ) : state === "blocked" ? (
        <p className="text-sm">
          Notices are blocked for ContractorCRM on this device. Allow them in your phone or browser settings, then come back
          here.
        </p>
      ) : state === "off" ? (
        <>
          <p className="text-sm text-muted-foreground">
            Get your notices on this device&apos;s lock screen, even when the app is closed. Turn it on for each phone or
            computer you use.
          </p>
          <Button type="button" className="h-12" disabled={pending} onClick={turnOn}>
            Turn on phone notices
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm">On for this device. The lock screen shows the date and time, never the customer or address.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-12" disabled={pending} onClick={test}>
              Send a test notice
            </Button>
            <Button type="button" variant="outline" className="h-12" disabled={pending} onClick={turnOff}>
              Turn off on this device
            </Button>
          </div>
        </>
      )}
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
    </section>
  );
}
