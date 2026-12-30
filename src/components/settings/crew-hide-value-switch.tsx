"use client";

import { setCrewHideJobValue } from "@/app/(app)/settings/crew-actions";

import { SettingSwitch } from "./setting-switch";

export function CrewHideValueSwitch({ hidden }: { hidden: boolean }) {
  return <SettingSwitch label="Hide jobs' estimated value from crew users" on={hidden} onChange={(next) => setCrewHideJobValue(next)} />;
}
