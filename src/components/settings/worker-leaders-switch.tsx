"use client";

import { setWorkerLeadersAllowed } from "@/app/(app)/settings/crew-actions";

import { SettingSwitch } from "./setting-switch";

/** `leading`: people without a login who lead a crew now, e.g. "Wes (Crew A)". */
export function WorkerLeadersSwitch({ allowed, leading }: { allowed: boolean; leading: string[] }) {
  return (
    <SettingSwitch
      label="Let crew members without a login be crew leaders"
      on={allowed}
      onChange={async (next) => {
        const losesLead = !next && leading.length > 0;
        if (losesLead && !window.confirm(`These people will stop being leaders: ${leading.join(", ")}. They stay on their crews.`)) {
          return;
        }
        return setWorkerLeadersAllowed(next);
      }}
    />
  );
}
