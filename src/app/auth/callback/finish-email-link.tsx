"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { failedLinkPath, parseEmailLinkHash } from "@/lib/auth/email-link";

import { finishEmailLink } from "./actions";

/** The tokens come after the # in the address, which only the browser can see. */
export function FinishEmailLink() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = new URLSearchParams(window.location.search).get("next");
    const tokens = parseEmailLinkHash(window.location.hash);
    // Don't leave login tokens in the address bar or history.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (!tokens) {
      router.replace(failedLinkPath(next));
      return;
    }
    finishEmailLink(tokens.accessToken, tokens.refreshToken, next)
      .catch(() => failedLinkPath(next))
      .then((path) => router.replace(path));
  }, [router]);

  return <p role="status">One moment, opening your link…</p>;
}
