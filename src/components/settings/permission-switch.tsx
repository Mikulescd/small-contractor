"use client";

import { useState, useTransition } from "react";

import { setRolePermission } from "@/app/(app)/settings/actions";
import { FormMessage } from "@/components/form-field";
import { PERMISSION_LABELS, type SwitchablePermission, type SwitchableRole } from "@/lib/auth/permissions";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

type Props = {
  role: SwitchableRole;
  permission: SwitchablePermission;
  allowed: boolean;
  canEdit: boolean;
};

/** A whole-row on/off switch (48px tall). Disabled for admins, who can only look. */
export function PermissionSwitch({ role, permission, allowed, canEdit }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const label = PERMISSION_LABELS[permission];

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await setRolePermission({ role, permission, allowed: !allowed });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={allowed}
        aria-label={`${ROLE_LABELS[role]}: ${label}`}
        disabled={!canEdit || pending}
        onClick={toggle}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span>{label}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-muted-foreground">{allowed ? "On" : "Off"}</span>
          <span
            aria-hidden
            className={cn(
              "flex h-7 w-12 items-center rounded-full p-0.5 transition-colors",
              allowed ? "bg-primary" : "bg-muted-foreground/40",
              (!canEdit || pending) && "opacity-50",
            )}
          >
            <span className={cn("size-6 rounded-full bg-background transition-transform", allowed && "translate-x-5")} />
          </span>
        </span>
      </button>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
