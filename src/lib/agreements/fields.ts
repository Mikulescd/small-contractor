import { z } from "zod";

import { rateInput } from "@/lib/sales/rates";

/**
 * Boxes placed on an agreement template. Positions are fractions of the page (0–1, from the top
 * left), so they fit any screen and any PDF page size.
 */
export const FIELD_TYPES = [
  "signature",
  "name",
  "date",
  "title",
  "effective_date",
  "rate",
  "tier_name",
  "company_name",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const SIGNERS = ["rep", "owner"] as const;
export type Signer = (typeof SIGNERS)[number];

/** Boxes someone fills in when they sign. The rest fill themselves from the agreement. */
export const SIGNER_TYPES: readonly FieldType[] = ["signature", "name", "date", "title"];

export const DATE_FORMATS = ["long", "month_day", "numeric"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

const unit = z.number().min(0).max(1);

export const fieldSchema = z
  .object({
    id: z.string().min(1).max(40),
    type: z.enum(FIELD_TYPES),
    signer: z.enum(SIGNERS).optional(),
    page: z.number().int().min(0).max(49),
    x: unit,
    y: unit,
    w: z.number().min(0.01).max(1),
    h: z.number().min(0.01).max(1),
    format: z.enum(DATE_FORMATS).optional(),
  })
  .refine((f) => f.x + f.w <= 1.0001 && f.y + f.h <= 1.0001, "Box goes off the page")
  .refine((f) => SIGNER_TYPES.includes(f.type) === (f.signer !== undefined), "Signer boxes need a signer")
  .refine((f) => f.type !== "title" || f.signer === "owner", "Only the owner has a title");
export type TemplateField = z.infer<typeof fieldSchema>;

export const fieldsSchema = z.array(fieldSchema).max(100);

export const FIELD_LABELS: Record<FieldType, string> = {
  signature: "Signature",
  name: "Printed name",
  date: "Date signed",
  title: "Title",
  effective_date: "Effective date",
  rate: "Commission rate",
  tier_name: "Tier name",
  company_name: "Company name",
};

export const SIGNER_LABELS: Record<Signer, string> = { rep: "Sales rep", owner: "Owner" };

export const DATE_FORMAT_LABELS: Record<DateFormat, string> = {
  long: "March 3, 2027",
  month_day: "March 3 (the year is printed)",
  numeric: "3/3/2027",
};

/** The choices in the "Add a box" list, in order. */
export const FIELD_CHOICES: { key: string; type: FieldType; signer?: Signer; label: string }[] = [
  { key: "signature:rep", type: "signature", signer: "rep", label: "Sales rep: signature" },
  { key: "name:rep", type: "name", signer: "rep", label: "Sales rep: printed name" },
  { key: "date:rep", type: "date", signer: "rep", label: "Sales rep: date signed" },
  { key: "signature:owner", type: "signature", signer: "owner", label: "Owner: signature" },
  { key: "name:owner", type: "name", signer: "owner", label: "Owner: printed name" },
  { key: "title:owner", type: "title", signer: "owner", label: "Owner: title" },
  { key: "date:owner", type: "date", signer: "owner", label: "Owner: date signed" },
  { key: "effective_date", type: "effective_date", label: "Effective date" },
  { key: "rate", type: "rate", label: "Commission rate (number only, like 12.5)" },
  { key: "tier_name", type: "tier_name", label: "Tier name" },
  { key: "company_name", type: "company_name", label: "Company name" },
];

export function fieldLabel(f: Pick<TemplateField, "type" | "signer">): string {
  return f.signer ? `${SIGNER_LABELS[f.signer]}: ${FIELD_LABELS[f.type].toLowerCase()}` : FIELD_LABELS[f.type];
}

/** A new box's size, as fractions of the page. */
export function defaultSize(type: FieldType): { w: number; h: number } {
  if (type === "signature") return { w: 0.3, h: 0.05 };
  if (type === "date" || type === "rate" || type === "effective_date") return { w: 0.18, h: 0.025 };
  return { w: 0.3, h: 0.025 };
}

/** Ready to send: a box for each signature. */
export function fieldsReady(fields: readonly Pick<TemplateField, "type" | "signer">[]): boolean {
  return SIGNERS.every((s) => fields.some((f) => f.type === "signature" && f.signer === s));
}

/** Keeps a box on its page after a move or resize. */
export function clampField<T extends TemplateField>(f: T): T {
  const w = Math.min(Math.max(f.w, 0.01), 1);
  const h = Math.min(Math.max(f.h, 0.01), 1);
  return { ...f, w, h, x: Math.min(Math.max(f.x, 0), 1 - w), y: Math.min(Math.max(f.y, 0), 1 - h) };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** A calendar date (YYYY-MM-DD) as words. No time zones: it's the date as written. */
export function formatDate(isoDate: string, format: DateFormat = "long"): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (format === "numeric") return `${m}/${d}/${y}`;
  if (format === "month_day") return `${MONTHS[m - 1]} ${d}`;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** Everything a box can show. Signatures are images, handled separately. */
export type FieldValues = {
  effectiveDate: string;
  rateBp: number | null;
  tierName: string | null;
  companyName: string;
  rep: { name: string | null; date: string | null };
  owner: { name: string | null; title: string | null; date: string | null };
};

export const SAMPLE_NAMES: Record<Signer, string> = { rep: "Sample Contractor", owner: "Sample Owner" };

/** Made-up values for previewing a template: today's date everywhere, and sample names. */
export function sampleValues(today: string, companyName: string): FieldValues {
  return {
    effectiveDate: today,
    rateBp: 1000,
    tierName: "Sample tier",
    companyName,
    rep: { name: SAMPLE_NAMES.rep, date: today },
    owner: { name: SAMPLE_NAMES.owner, title: "Owner", date: today },
  };
}

/** The text a box shows, or null if it's empty for now (someone hasn't signed yet). */
export function fieldText(f: TemplateField, v: FieldValues): string | null {
  switch (f.type) {
    case "effective_date":
      return formatDate(v.effectiveDate, f.format);
    case "rate":
      return v.rateBp === null ? null : rateInput(v.rateBp);
    case "tier_name":
      return v.tierName;
    case "company_name":
      return v.companyName;
    case "name":
      return f.signer ? v[f.signer].name : null;
    case "title":
      return v.owner.title;
    case "date": {
      const date = f.signer ? v[f.signer].date : null;
      return date ? formatDate(date, f.format) : null;
    }
    default:
      return null;
  }
}
