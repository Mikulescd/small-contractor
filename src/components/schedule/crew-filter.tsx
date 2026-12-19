"use client";

import { useRouter, useSearchParams } from "next/navigation";

import type { CrewOption } from "./visit-form";

/** Shows one crew's work. Kept in the address, so it stays while changing weeks. */
export function CrewFilter({ crews, selected }: { crews: CrewOption[]; selected: string }) {
  const router = useRouter();
  const params = useSearchParams();

  function choose(crew: string) {
    const next = new URLSearchParams(params);
    if (crew) next.set("crew", crew);
    else next.delete("crew");
    router.push(`/calendar?${next}`);
  }

  return (
    <select
      aria-label="Show crew"
      value={selected}
      onChange={(e) => choose(e.target.value)}
      className="h-12 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base sm:w-56 md:text-sm"
    >
      <option value="">All crews</option>
      <option value="none">No crew yet</option>
      {crews.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
          {c.retired ? " (retired)" : ""}
        </option>
      ))}
    </select>
  );
}
