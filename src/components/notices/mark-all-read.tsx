"use client";

import { useTransition } from "react";

import { markAllNoticesRead } from "@/app/(app)/notices/actions";
import { Button } from "@/components/ui/button";

/** Tells the nav badge to check again once the notices are marked read. */
export const NOTICES_CHANGED = "notices:changed";

export function MarkAllRead() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      className="h-10"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await markAllNoticesRead();
          window.dispatchEvent(new Event(NOTICES_CHANGED));
        })
      }
    >
      Mark all read
    </Button>
  );
}
