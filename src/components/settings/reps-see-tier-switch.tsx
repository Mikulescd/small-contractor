"use client";

import { setRepsSeeTier } from "@/app/(app)/settings/sales-actions";

import { SettingSwitch } from "./setting-switch";

export function RepsSeeTierSwitch({ on }: { on: boolean }) {
  return <SettingSwitch label="Sales reps can see their own tier and rate" on={on} onChange={setRepsSeeTier} />;
}
