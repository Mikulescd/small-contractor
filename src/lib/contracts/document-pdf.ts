import { PDFDocument } from "pdf-lib";

import type { PageSize } from "@/lib/agreements/stamp";

import { isSignedKey, type ContractField, type ContractSigner, type ContractValues } from "./fields";
import { stampContract } from "./stamp";

export type TemplatePart = { bytes: Uint8Array; fields: ContractField[] };

/**
 * One PDF made of every contract for the job, filled in with the job's details. Boxes filled at
 * signing (signatures, initials, dates, the company signer) are left empty and come back with their
 * pages counted across the joined PDF.
 */
export async function fillDocument(
  parts: TemplatePart[],
  values: ContractValues,
): Promise<{ pdf: Uint8Array; pages: PageSize[]; fields: ContractField[] }> {
  const out = await PDFDocument.create();
  const fields: ContractField[] = [];
  const pages: PageSize[] = [];
  for (const [n, part] of parts.entries()) {
    const filled = await stampContract({
      template: part.bytes,
      fields: part.fields.filter((f) => !isSignedKey(f.key)),
      values,
      signatures: {},
      initials: {},
    });
    const doc = await PDFDocument.load(filled);
    const offset = pages.length;
    const copied = await out.copyPages(doc, doc.getPageIndices());
    for (const page of copied) {
      out.addPage(page);
      const { width, height } = page.getSize();
      pages.push({ w: width, h: height });
    }
    for (const f of part.fields.filter((f) => isSignedKey(f.key))) {
      fields.push({ ...f, id: `${n}-${f.id}`, page: f.page + offset });
    }
  }
  return { pdf: await out.save(), pages, fields };
}

/** The filled PDF with everyone's signatures, initials and dates, and the signing record last. */
export async function finishDocument(input: {
  filled: Uint8Array;
  fields: ContractField[];
  values: ContractValues;
  signatures: Partial<Record<ContractSigner, string>>;
  initials: Partial<Record<ContractSigner, string>>;
  /** Each owner box's own picture, by field id. */
  marks?: Record<string, string>;
  record: { heading: string; lines: string[] };
}): Promise<Uint8Array> {
  return stampContract({
    template: input.filled,
    fields: input.fields,
    values: input.values,
    signatures: input.signatures,
    initials: input.initials,
    marks: input.marks,
    record: input.record,
  });
}

/** JSON with keys in order, so a copy saved in the database (which reorders keys) compares equal. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/** Who signs, in order, for a document with or without a second owner. */
export function signingOrder(hasOwner2: boolean): ContractSigner[] {
  return hasOwner2 ? ["owner1", "owner2", "rep", "company"] : ["owner1", "rep", "company"];
}

/** The first signer in order who hasn't signed, or null when everyone has. */
export function nextSigner(hasOwner2: boolean, signed: readonly ContractSigner[]): ContractSigner | null {
  return signingOrder(hasOwner2).find((s) => !signed.includes(s)) ?? null;
}
