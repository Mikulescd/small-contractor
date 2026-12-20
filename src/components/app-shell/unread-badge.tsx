"use client";

import { useEffect, useState } from "react";

import { NOTICES_CHANGED } from "@/components/notices/mark-all-read";

const REFRESH_MS = 60_000;

/**
 * Unread notice count on the Notices tab. Checks again when `pathname` changes (every page
 * change), every minute, and when the app comes back to the front.
 */
export function UnreadBadge({ pathname, className }: { pathname: string; className?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/notices/count", { cache: "no-store" });
        const data: unknown = res.ok ? await res.json() : null;
        const next = data && typeof data === "object" && "count" in data ? Number(data.count) : 0;
        if (!cancelled) setCount(Number.isFinite(next) ? next : 0);
      } catch {
        // Offline or signed out: keep the last count.
      }
    }
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTICES_CHANGED, load);
    return () => {
      window.removeEventListener(NOTICES_CHANGED, load);
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  if (count === 0) return null;
  return (
    <span
      data-testid="unread-badge"
      aria-label={`${count} unread`}
      className={
        className ??
        "min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground"
      }
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
