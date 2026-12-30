"use client";

import { setPushKind } from "@/app/(app)/settings/crew-actions";
import { NOTICE_LABELS, type NoticeKind } from "@/lib/notices/kinds";

import { SettingSwitch } from "./setting-switch";

/**
 * One switch per kind of notice: on = it also goes to phones. `shown`: the kinds for this menu
 * (crew kinds in Crew settings, sales kinds in Sales settings).
 */
export function PhoneNoticeKinds({
  kinds,
  shown,
  canEdit,
  label = "Kinds of phone notices",
}: {
  kinds: NoticeKind[];
  shown: readonly NoticeKind[];
  canEdit: boolean;
  label?: string;
}) {
  return (
    <ul className="grid gap-1" aria-label={label}>
      {shown.map((kind) => (
        <li key={kind}>
          <SettingSwitch
            label={NOTICE_LABELS[kind]}
            accessibleLabel={`Phone notices: ${NOTICE_LABELS[kind]}`}
            on={kinds.includes(kind)}
            disabled={!canEdit}
            onChange={(next) => setPushKind(kind, next)}
          />
        </li>
      ))}
    </ul>
  );
}
