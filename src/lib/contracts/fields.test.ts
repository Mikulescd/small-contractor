// @vitest-environment node
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import type { ScopeItem } from "@/lib/scope/items";

import {
  addBusinessDays,
  contractChoices,
  contractFieldLabel,
  contractFieldsSchema,
  contractFieldText,
  contractSampleValues,
  initialsOf,
  type ContractField,
} from "./fields";
import { stampContract } from "./stamp";

const items: ScopeItem[] = [
  { id: "00000000-0000-4000-8000-000000000001", section: "roofing", name: "Roofing material", choices: ["Shingle", "Tile"], numberLabel: null, textLabel: "Brand", position: 1, retired: false },
  { id: "00000000-0000-4000-8000-000000000002", section: "trades", name: "Old item", choices: [], numberLabel: null, textLabel: null, position: 2, retired: true },
];
const company = { name: "Acme Roofing LLC", address: "1 Main St", phone: "555", email: "a@b.c", license: "L-1", warrantyUrl: "https://x.example/w" };
const box = (f: Partial<ContractField> & Pick<ContractField, "key">): ContractField => ({ id: "a", page: 0, x: 0.1, y: 0.1, w: 0.3, h: 0.02, ...f });

it("counts business days, skipping weekends", () => {
  expect(addBusinessDays("2027-01-01", 3)).toBe("2027-01-06"); // Fri → Wed (Sat, Sun skipped)
  expect(addBusinessDays("2027-01-01", 3, false)).toBe("2027-01-05"); // Saturday counts
  expect(addBusinessDays("2027-01-04", 3)).toBe("2027-01-07");
});

describe("boxes", () => {
  it("offers each current scope item's boxes and not retired ones", () => {
    const labels = contractChoices(items).map((c) => c.label);
    expect(labels).toContain("Roofing material: mark Shingle");
    expect(labels).toContain("Roofing material: Brand");
    expect(labels).toContain("Roofing material: all answers");
    expect(labels.some((l) => l.startsWith("Old item"))).toBe(false);
  });
  it("checks scope boxes name their item and choice", () => {
    expect(contractFieldsSchema.safeParse([box({ key: "scope_mark" })]).success).toBe(false);
    expect(contractFieldsSchema.safeParse([box({ key: "scope_choice", itemId: items[0]!.id })]).success).toBe(false);
    expect(contractFieldsSchema.safeParse([box({ key: "scope_choice", itemId: items[0]!.id, choice: "Tile" })]).success).toBe(true);
    expect(contractFieldsSchema.safeParse([box({ key: "claim_number", x: 0.9 })]).success).toBe(false);
  });
  it("labels a box for a scope item that was removed", () => {
    expect(contractFieldLabel({ key: "scope_mark", itemId: "00000000-0000-4000-8000-000000000009" }, items)).toBe(
      "Removed scope item: mark when picked",
    );
  });
});

describe("what boxes show", () => {
  const v = contractSampleValues("2027-03-05", company, items);
  it("fills job, company and money boxes", () => {
    expect(contractFieldText(box({ key: "owner_names" }), v)).toBe("Sample Owner and Sample Second Owner");
    expect(contractFieldText(box({ key: "out_of_pocket" }), v)).toBe("$1,500");
    expect(contractFieldText(box({ key: "company_name" }), v)).toBe("Acme Roofing LLC");
    expect(contractFieldText(box({ key: "cancel_by", format: "numeric" }), v)).toBe("3/10/2027");
  });
  it("marks only the choice that was picked, and the deductible timing", () => {
    const id = items[0]!.id;
    expect(contractFieldText(box({ key: "scope_choice", itemId: id, choice: "Shingle" }), v)).toBe("");
    expect(contractFieldText(box({ key: "scope_choice", itemId: id, choice: "Tile" }), v)).toBeNull();
    expect(contractFieldText(box({ key: "deductible_signing" }), v)).toBe("");
    expect(contractFieldText(box({ key: "deductible_commencement" }), v)).toBeNull();
    expect(contractFieldText(box({ key: "scope_summary", itemId: id }), v)).toBe("Shingle · Brand: Sample");
  });
  it("leaves Owner 2's boxes empty on a job with one owner", () => {
    expect(contractFieldText(box({ key: "owner2_name" }), { ...v, owner2: null })).toBeNull();
    expect(contractFieldText(box({ key: "owner_names" }), { ...v, owner2: null })).toBe("Sample Owner");
  });
});

it("initials from a name", () => {
  expect(initialsOf("Sample Second Owner")).toBe("SSO");
  expect(initialsOf(null)).toBe("");
});

it("stamps text, wrapped notes and marks onto the PDF without changing its pages", async () => {
  const doc = await PDFDocument.create();
  doc.addPage([612, 1008]);
  const template = await doc.save();
  const v = contractSampleValues("2027-03-05", company, items);
  const out = await stampContract({
    template,
    fields: [
      box({ key: "claim_number" }),
      box({ key: "notes", y: 0.3, h: 0.05 }),
      box({ key: "scope_choice", itemId: items[0]!.id, choice: "Shingle", y: 0.5, w: 0.02, mark: "dot" }),
      box({ key: "owner1_signature", y: 0.6 }),
      box({ key: "owner2_initials", y: 0.7, w: 0.08 }),
    ],
    values: v,
    signatures: {},
    initials: {},
    sampleText: { signatures: { owner1: "Sample Owner" }, initials: { owner2: "SSO" } },
  });
  const stamped = await PDFDocument.load(out);
  expect(stamped.getPageCount()).toBe(1);
  expect(stamped.getPage(0).getSize()).toEqual({ width: 612, height: 1008 });
  expect(out.length).toBeGreaterThan(template.length);
});
