import { z } from "zod";

import { DATE_FORMATS, formatDate, type DateFormat } from "@/lib/agreements/fields";
import { formatCents } from "@/lib/money";
import { answerSummary, formatAmount, type ScopeAnswer, type ScopeItem } from "@/lib/scope/items";

/**
 * Boxes on a customer contract template (migration 0033). Positions are fractions of the page, like
 * the contractor agreement's. Each box shows one thing from the job, the company, or a signer.
 */

export const CONTRACT_SIGNERS = ["owner1", "owner2", "rep", "company"] as const;
export type ContractSigner = (typeof CONTRACT_SIGNERS)[number];
export const CONTRACT_SIGNER_LABELS: Record<ContractSigner, string> = {
  owner1: "Owner 1",
  owner2: "Owner 2",
  rep: "Sales rep",
  company: "Company signer",
};

type KeyInfo = {
  label: string;
  group: string;
  /** How it's drawn. */
  kind: "text" | "date" | "multiline" | "signature" | "initials" | "mark";
  signer?: ContractSigner;
  /** Filled in when someone signs (Step 3); empty until then. */
  signed?: boolean;
};

/** Every box that isn't about one scope item, in the order the "Add a box" list shows them. */
export const CONTRACT_KEYS = {
  owner1_name: { label: "Owner 1: name", group: "Owner 1", kind: "text", signer: "owner1" },
  owner1_phone: { label: "Owner 1: phone", group: "Owner 1", kind: "text", signer: "owner1" },
  owner1_email: { label: "Owner 1: email", group: "Owner 1", kind: "text", signer: "owner1" },
  owner1_signature: { label: "Owner 1: signature", group: "Owner 1", kind: "signature", signer: "owner1", signed: true },
  owner1_initials: { label: "Owner 1: initials", group: "Owner 1", kind: "initials", signer: "owner1", signed: true },
  owner1_date: { label: "Owner 1: date signed", group: "Owner 1", kind: "date", signer: "owner1", signed: true },
  owner2_name: { label: "Owner 2: name", group: "Owner 2", kind: "text", signer: "owner2" },
  owner2_phone: { label: "Owner 2: phone", group: "Owner 2", kind: "text", signer: "owner2" },
  owner2_email: { label: "Owner 2: email", group: "Owner 2", kind: "text", signer: "owner2" },
  owner2_signature: { label: "Owner 2: signature", group: "Owner 2", kind: "signature", signer: "owner2", signed: true },
  owner2_initials: { label: "Owner 2: initials", group: "Owner 2", kind: "initials", signer: "owner2", signed: true },
  owner2_date: { label: "Owner 2: date signed", group: "Owner 2", kind: "date", signer: "owner2", signed: true },
  owner_names: { label: "Owner names (1 and 2)", group: "Job", kind: "text" },
  property_address: { label: "Property address", group: "Job", kind: "text" },
  job_title: { label: "Job title", group: "Job", kind: "text" },
  insurance_company: { label: "Insurance company", group: "Job", kind: "text" },
  claim_number: { label: "Claim #", group: "Job", kind: "text" },
  policy_number: { label: "Policy #", group: "Job", kind: "text" },
  date_of_loss: { label: "Date of loss", group: "Job", kind: "date" },
  estimated_start: { label: "Estimated start date", group: "Job", kind: "date" },
  estimated_completion: { label: "Estimated completion date", group: "Job", kind: "date" },
  notes: { label: "Notes and upgrades", group: "Job", kind: "multiline" },
  exclusions: { label: "Exclusions", group: "Job", kind: "multiline" },
  contract_price: { label: "Contract price (estimated value)", group: "Money", kind: "text" },
  deductible: { label: "Deductible", group: "Money", kind: "text" },
  deductible_signing: { label: "Mark: deductible paid on signing", group: "Money", kind: "mark" },
  deductible_commencement: { label: "Mark: deductible paid on commencement", group: "Money", kind: "mark" },
  upgrades: { label: "Upgrades", group: "Money", kind: "text" },
  out_of_pocket: { label: "Total out of pocket", group: "Money", kind: "text" },
  contract_date: { label: "Contract date (day Owner 1 signs)", group: "Dates", kind: "date", signed: true },
  cancel_by: { label: "Cancel-by date (3 business days later)", group: "Dates", kind: "date", signed: true },
  company_name: { label: "Company legal name", group: "Company", kind: "text" },
  company_address: { label: "Company address", group: "Company", kind: "text" },
  company_phone: { label: "Company phone", group: "Company", kind: "text" },
  company_email: { label: "Company email", group: "Company", kind: "text" },
  company_license: { label: "License number", group: "Company", kind: "text" },
  warranty_url: { label: "Warranty web address", group: "Company", kind: "text" },
  rep_name: { label: "Sales rep: name", group: "Sales rep", kind: "text", signer: "rep" },
  rep_phone: { label: "Sales rep: phone", group: "Sales rep", kind: "text", signer: "rep" },
  rep_email: { label: "Sales rep: email", group: "Sales rep", kind: "text", signer: "rep" },
  rep_signature: { label: "Sales rep: signature", group: "Sales rep", kind: "signature", signer: "rep", signed: true },
  rep_date: { label: "Sales rep: date signed", group: "Sales rep", kind: "date", signer: "rep", signed: true },
  company_signature: { label: "Company signer: signature", group: "Company signer", kind: "signature", signer: "company", signed: true },
  company_signer_name: { label: "Company signer: name", group: "Company signer", kind: "text", signer: "company", signed: true },
  company_signer_title: { label: "Company signer: job title", group: "Company signer", kind: "text", signer: "company", signed: true },
  company_date: { label: "Company signer: date signed", group: "Company signer", kind: "date", signer: "company", signed: true },
} satisfies Record<string, KeyInfo>;
export type PlainKey = keyof typeof CONTRACT_KEYS;

/** Boxes about one scope item: a mark when it's picked, a mark for one of its choices, or its answers. */
export const SCOPE_KEYS = ["scope_mark", "scope_choice", "scope_number", "scope_text", "scope_summary"] as const;
export type ScopeKey = (typeof SCOPE_KEYS)[number];
export type ContractKey = PlainKey | ScopeKey;

export const MARK_STYLES = ["x", "dot"] as const;
export type MarkStyle = (typeof MARK_STYLES)[number];
export const MARK_STYLE_LABELS: Record<MarkStyle, string> = { x: "An X", dot: "A filled circle" };

const unit = z.number().min(0).max(1);
const ALL_KEYS = [...(Object.keys(CONTRACT_KEYS) as PlainKey[]), ...SCOPE_KEYS] as unknown as [ContractKey, ...ContractKey[]];

export const contractFieldSchema = z
  .object({
    id: z.string().min(1).max(40),
    key: z.enum(ALL_KEYS),
    page: z.number().int().min(0).max(49),
    x: unit,
    y: unit,
    w: z.number().min(0.005).max(1),
    h: z.number().min(0.005).max(1),
    itemId: z.uuid().optional(),
    choice: z.string().min(1).max(40).optional(),
    format: z.enum(DATE_FORMATS).optional(),
    mark: z.enum(MARK_STYLES).optional(),
  })
  .refine((f) => f.x + f.w <= 1.0001 && f.y + f.h <= 1.0001, "Box goes off the page")
  .refine((f) => isScopeKey(f.key) === (f.itemId !== undefined), "Scope boxes need their item")
  .refine((f) => (f.key === "scope_choice") === (f.choice !== undefined), "Choice marks need their choice");
export type ContractField = z.infer<typeof contractFieldSchema>;
export const contractFieldsSchema = z.array(contractFieldSchema).max(300);

export function isScopeKey(key: ContractKey): key is ScopeKey {
  return (SCOPE_KEYS as readonly string[]).includes(key);
}

/** How a box is drawn. */
export function fieldKind(f: Pick<ContractField, "key">): KeyInfo["kind"] {
  if (f.key === "scope_mark" || f.key === "scope_choice") return "mark";
  if (isScopeKey(f.key)) return "text";
  return CONTRACT_KEYS[f.key].kind;
}

/** Filled in as people sign (signatures, initials, signing dates, the company signer), not when the document is made. */
export function isSignedKey(key: ContractKey): boolean {
  return !isScopeKey(key) && Boolean((CONTRACT_KEYS[key] as KeyInfo).signed);
}

export function fieldSigner(f: Pick<ContractField, "key">): ContractSigner | undefined {
  return isScopeKey(f.key) ? undefined : (CONTRACT_KEYS[f.key] as KeyInfo).signer;
}

/** "Owner 1: signature", "Tear off: Layers", "Roofing material: mark Shingle". */
export function contractFieldLabel(f: Pick<ContractField, "key" | "itemId" | "choice">, items: ScopeItem[]): string {
  if (!isScopeKey(f.key)) return CONTRACT_KEYS[f.key].label;
  const item = items.find((i) => i.id === f.itemId);
  const name = item?.name ?? "Removed scope item";
  switch (f.key) {
    case "scope_mark":
      return `${name}: mark when picked`;
    case "scope_choice":
      return `${name}: mark ${f.choice}`;
    case "scope_number":
      return `${name}: ${item?.numberLabel ?? "number"}`;
    case "scope_text":
      return `${name}: ${item?.textLabel ?? "text"}`;
    default:
      return `${name}: all answers`;
  }
}

export type ContractChoice = {
  key: string;
  label: string;
  group: string;
  field: Pick<ContractField, "key" | "itemId" | "choice">;
};

/** Everything the "Add a box" list offers, grouped, including each current scope item's boxes. */
export function contractChoices(items: ScopeItem[]): ContractChoice[] {
  const plain = (Object.entries(CONTRACT_KEYS) as [PlainKey, KeyInfo][]).map(([key, info]) => ({
    key,
    label: info.label,
    group: info.group,
    field: { key },
  }));
  const scope = items
    .filter((i) => !i.retired)
    .flatMap((i) => {
      const group = `Scope: ${i.name}`;
      const out: ContractChoice[] = [
        { key: `scope_mark:${i.id}`, label: `${i.name}: mark when picked`, group, field: { key: "scope_mark", itemId: i.id } },
      ];
      for (const c of i.choices) {
        out.push({
          key: `scope_choice:${i.id}:${c}`,
          label: `${i.name}: mark ${c}`,
          group,
          field: { key: "scope_choice", itemId: i.id, choice: c },
        });
      }
      if (i.numberLabel) out.push({ key: `scope_number:${i.id}`, label: `${i.name}: ${i.numberLabel}`, group, field: { key: "scope_number", itemId: i.id } });
      if (i.textLabel) out.push({ key: `scope_text:${i.id}`, label: `${i.name}: ${i.textLabel}`, group, field: { key: "scope_text", itemId: i.id } });
      if (i.choices.length || i.numberLabel || i.textLabel) {
        out.push({ key: `scope_summary:${i.id}`, label: `${i.name}: all answers`, group, field: { key: "scope_summary", itemId: i.id } });
      }
      return out;
    });
  return [...plain, ...scope];
}

/** A new box's size, as fractions of the page. */
export function contractDefaultSize(f: Pick<ContractField, "key">): { w: number; h: number } {
  const kind = fieldKind(f);
  if (kind === "mark") return { w: 0.016, h: 0.011 };
  if (kind === "signature") return { w: 0.28, h: 0.035 };
  if (kind === "initials") return { w: 0.08, h: 0.03 };
  if (kind === "multiline") return { w: 0.6, h: 0.06 };
  if (kind === "date") return { w: 0.16, h: 0.016 };
  return { w: 0.28, h: 0.016 };
}

/** Ready to use: a box for Owner 1's signature. */
export function contractFieldsReady(fields: readonly Pick<ContractField, "key">[]): boolean {
  return fields.some((f) => f.key === "owner1_signature");
}

/** A party's details as they print. */
type Party = { name: string | null; phone: string | null; email: string | null };

/** Everything a contract's boxes can show. Signatures and initials are images, handled separately. */
export type ContractValues = {
  owner1: Party;
  owner2: Party | null;
  propertyAddress: string | null;
  jobTitle: string | null;
  insuranceCompany: string | null;
  claimNumber: string | null;
  policyNumber: string | null;
  dateOfLoss: string | null;
  estimatedStart: string | null;
  estimatedCompletion: string | null;
  notes: string | null;
  exclusions: string | null;
  contractPriceCents: number | null;
  deductibleCents: number | null;
  deductibleTiming: string | null;
  upgradesCents: number | null;
  outOfPocketCents: number | null;
  company: { name: string; address: string | null; phone: string | null; email: string | null; license: string | null; warrantyUrl: string | null };
  rep: Party;
  companySigner: { name: string | null; title: string | null };
  /** When each signer signed (YYYY-MM-DD), once they have. */
  signedOn: Partial<Record<ContractSigner, string>>;
  contractDate: string | null;
  cancelBy: string | null;
  scope: ScopeAnswer[];
  items: ScopeItem[];
};

const date = (v: string | null | undefined, f: ContractField) => (v ? formatDate(v, f.format as DateFormat | undefined) : null);
const money = (cents: number | null) => (cents === null ? null : formatCents(cents));

/** The text a box shows, or null when it's empty for now. Marks return "" when they're marked. */
export function contractFieldText(f: ContractField, v: ContractValues): string | null {
  if (isScopeKey(f.key)) {
    const answer = v.scope.find((a) => a.itemId === f.itemId);
    const item = v.items.find((i) => i.id === f.itemId);
    if (!answer || !item) return null;
    switch (f.key) {
      case "scope_mark":
        return "";
      case "scope_choice":
        return answer.choice === f.choice ? "" : null;
      case "scope_number":
        return answer.amount === null ? null : formatAmount(answer.amount);
      case "scope_text":
        return answer.detail;
      default:
        return answerSummary(item, answer) || null;
    }
  }
  const owner2 = v.owner2;
  switch (f.key) {
    case "owner1_name":
      return v.owner1.name;
    case "owner1_phone":
      return v.owner1.phone;
    case "owner1_email":
      return v.owner1.email;
    case "owner2_name":
      return owner2?.name ?? null;
    case "owner2_phone":
      return owner2?.phone ?? null;
    case "owner2_email":
      return owner2?.email ?? null;
    case "owner1_date":
    case "owner2_date":
    case "rep_date":
    case "company_date":
      return date(v.signedOn[f.key.replace("_date", "") as ContractSigner], f);
    case "owner_names":
      return [v.owner1.name, owner2?.name].filter(Boolean).join(" and ") || null;
    case "property_address":
      return v.propertyAddress;
    case "job_title":
      return v.jobTitle;
    case "insurance_company":
      return v.insuranceCompany;
    case "claim_number":
      return v.claimNumber;
    case "policy_number":
      return v.policyNumber;
    case "date_of_loss":
      return date(v.dateOfLoss, f);
    case "estimated_start":
      return date(v.estimatedStart, f);
    case "estimated_completion":
      return date(v.estimatedCompletion, f);
    case "notes":
      return v.notes;
    case "exclusions":
      return v.exclusions;
    case "contract_price":
      return money(v.contractPriceCents);
    case "deductible":
      return money(v.deductibleCents);
    case "deductible_signing":
      return v.deductibleTiming === "signing" ? "" : null;
    case "deductible_commencement":
      return v.deductibleTiming === "commencement" ? "" : null;
    case "upgrades":
      return money(v.upgradesCents);
    case "out_of_pocket":
      return money(v.outOfPocketCents);
    case "contract_date":
      return date(v.contractDate, f);
    case "cancel_by":
      return date(v.cancelBy, f);
    case "company_name":
      return v.company.name;
    case "company_address":
      return v.company.address;
    case "company_phone":
      return v.company.phone;
    case "company_email":
      return v.company.email;
    case "company_license":
      return v.company.license;
    case "warranty_url":
      return v.company.warrantyUrl;
    case "rep_name":
      return v.rep.name;
    case "rep_phone":
      return v.rep.phone;
    case "rep_email":
      return v.rep.email;
    case "company_signer_name":
      return v.companySigner.name;
    case "company_signer_title":
      return v.companySigner.title;
    default:
      return null; // signatures and initials
  }
}

/** YYYY-MM-DD plus `days` business days, skipping Sundays (and Saturdays when `skipSaturday`). */
export function addBusinessDays(isoDate: string, days: number, skipSaturday = true): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day === 0 || (skipSaturday && day === 6)) continue;
    left -= 1;
  }
  return d.toISOString().slice(0, 10);
}

export const CONTRACT_SAMPLE_NAMES: Record<ContractSigner, string> = {
  owner1: "Sample Owner",
  owner2: "Sample Second Owner",
  rep: "Sample Rep",
  company: "Sample Manager",
};

/** Made-up job values for previewing a template: today's date, sample people, every scope item picked. */
export function contractSampleValues(
  today: string,
  company: ContractValues["company"],
  items: ScopeItem[],
): ContractValues {
  const active = items.filter((i) => !i.retired);
  return {
    owner1: { name: CONTRACT_SAMPLE_NAMES.owner1, phone: "(555) 555-0101", email: "owner@example.com" },
    owner2: { name: CONTRACT_SAMPLE_NAMES.owner2, phone: "(555) 555-0102", email: "second.owner@example.com" },
    propertyAddress: "123 Sample St, Sample City, UT 84000",
    jobTitle: "Replacement – 123 Sample St",
    insuranceCompany: "Sample Insurance",
    claimNumber: "CLAIM-12345",
    policyNumber: "POLICY-67890",
    dateOfLoss: today,
    estimatedStart: today,
    estimatedCompletion: today,
    notes: "Sample notes and upgrades. Long notes wrap onto more lines inside the box.",
    exclusions: "Sample exclusions.",
    contractPriceCents: 1_200_000,
    deductibleCents: 100_000,
    deductibleTiming: "signing",
    upgradesCents: 50_000,
    outOfPocketCents: 150_000,
    company,
    rep: { name: CONTRACT_SAMPLE_NAMES.rep, phone: "(555) 555-0103", email: "rep@example.com" },
    companySigner: { name: CONTRACT_SAMPLE_NAMES.company, title: "Sales Manager" },
    signedOn: { owner1: today, owner2: today, rep: today, company: today },
    contractDate: today,
    cancelBy: addBusinessDays(today, 3),
    scope: active.map((i) => ({
      itemId: i.id,
      choice: i.choices[0] ?? null,
      amount: i.numberLabel ? 2 : null,
      detail: i.textLabel ? "Sample" : null,
    })),
    items: active,
  };
}

/** Initials from a name: "Sample Second Owner" → "SSO". */
export function initialsOf(name: string | null): string {
  return (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .join("")
    .slice(0, 4);
}
