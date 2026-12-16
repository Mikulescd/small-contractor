"use client";

import Form from "next/form";

import { Input } from "@/components/ui/input";
import { JOB_TYPES, JOB_TYPE_LABELS } from "@/lib/jobs/constants";
import type { JobFilters as Filters } from "@/lib/jobs/queries";

const selectClass =
  "h-12 w-full rounded-lg border border-input bg-background px-3 text-base md:text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** GET form: filters live in the URL, so they survive refresh and can be shared. Applies on change. */
export function JobFilters({
  filters,
  stages,
  members,
}: {
  filters: Filters;
  stages: { id: string; name: string }[];
  members: { userId: string; name: string }[];
}) {
  const submit = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();
  return (
    <Form action="/jobs" replace scroll={false} role="search" aria-label="Filter jobs" className="grid gap-2">
      <input type="hidden" name="view" value="list" />
      <Input
        type="search"
        name="q"
        aria-label="Search jobs"
        placeholder="Search title, customer or phone"
        defaultValue={filters.q ?? ""}
        className="h-12 px-3"
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <select name="stage" aria-label="Stage" defaultValue={filters.stage ?? ""} onChange={submit} className={selectClass}>
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select name="type" aria-label="Job type" defaultValue={filters.type ?? ""} onChange={submit} className={selectClass}>
          <option value="">All types</option>
          {JOB_TYPES.map((t) => (
            <option key={t} value={t}>
              {JOB_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <select name="owner" aria-label="Sales rep" defaultValue={filters.owner ?? ""} onChange={submit} className={selectClass}>
          <option value="">All reps</option>
          <option value="none">Unassigned</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </select>
        <select name="kind" aria-label="Retail or insurance" defaultValue={filters.kind ?? ""} onChange={submit} className={selectClass}>
          <option value="">Retail & insurance</option>
          <option value="retail">Retail</option>
          <option value="insurance">Insurance</option>
        </select>
      </div>
    </Form>
  );
}
