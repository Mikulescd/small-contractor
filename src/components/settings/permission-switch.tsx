"use client";

import { setRolePermission } from "@/app/(app)/settings/actions";
import { PERMISSION_LABELS, type SwitchablePermission, type SwitchableRole } from "@/lib/auth/permissions";
import { ROLE_LABELS } from "@/lib/auth/roles";

import { SettingSwitch } from "./setting-switch";

type Props = {
  role: SwitchableRole;
  permission: SwitchablePermission;
  allowed: boolean;
  canEdit: boolean;
};

/** One permission for one role. Disabled for admins, who can only look. */
export function PermissionSwitch({ role, permission, allowed, canEdit }: Props) {
  const label = PERMISSION_LABELS[permission];
  return (
    <SettingSwitch
      label={label}
      accessibleLabel={`${ROLE_LABELS[role]}: ${label}`}
      on={allowed}
      disabled={!canEdit}
      onChange={(next) => setRolePermission({ role, permission, allowed: next })}
    />
  );
}
