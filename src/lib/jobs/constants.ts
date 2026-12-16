/** Must match the jobs_job_type_check constraint (migration 0002). */
export const JOB_TYPES = ["replacement", "repair", "inspection", "gutters", "other"] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const JOB_TYPE_LABELS: Record<JobType, string> = {
  replacement: "Replacement",
  repair: "Repair",
  inspection: "Inspection",
  gutters: "Gutters",
  other: "Other",
};

export function jobTypeLabel(value: string): string {
  return JOB_TYPE_LABELS[value as JobType] ?? value;
}

/** Title used when the user leaves it blank: "Replacement – 12 Oak St". */
export function defaultJobTitle(jobType: string, street: string | null | undefined, contactName: string | null | undefined) {
  const where = street || contactName;
  return where ? `${jobTypeLabel(jobType)} – ${where}` : jobTypeLabel(jobType);
}
