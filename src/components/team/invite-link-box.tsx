"use client";

import { CheckIcon, CopyIcon, Share2Icon } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

const noopSubscribe = () => () => {};

/** The invite link with Copy (and Share on phones). The link is shown once; it isn't stored. */
export function InviteLinkBox({ link, email }: { link: string; email: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Clipboard blocked (older browser / not https): select the text so they can copy it.
      (document.getElementById(id) as HTMLInputElement | null)?.select();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    try {
      await navigator.share({ title: "Join our team", text: "Here's your invite:", url: link });
    } catch {
      // Cancelled: nothing to do.
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4" role="status">
      <p className="text-sm">
        Send this link to <span className="font-medium break-all">{email}</span>. It works for 7 days, and only for
        that email.
      </p>
      <label htmlFor={id} className="sr-only">
        Invite link
      </label>
      <input
        id={id}
        readOnly
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        className="h-12 w-full rounded-lg border bg-background px-3 font-mono text-xs"
      />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="touch" onClick={copy}>
          {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        {canShare ? (
          <Button type="button" size="touch" variant="outline" onClick={share}>
            <Share2Icon aria-hidden />
            Share
          </Button>
        ) : null}
      </div>
    </div>
  );
}
