"use client";

import { setPushKind } from "@/app/(app)/settings/crew-actions";
import { NOTICE_KINDS, NOTICE_LABELS, type NoticeKind } from "@/lib/notices/kinds";

import { SettingSwitch } from "./setting-switch";

/** One switch per kind of notice: on = it also goes to phones. */
export function PhoneNoticeKinds({ kinds, canEdit }: { kinds: NoticeKind[]; canEdit: boolean }) {
  return (
    <ul className="grid gap-1" aria-label="Kinds of phone notices">
      {NOTICE_KINDS.map((kind) => (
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
