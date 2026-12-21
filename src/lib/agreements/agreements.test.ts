// @vitest-environment node
import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  clampField,
  fieldsReady,
  fieldsSchema,
  fieldText,
  formatDate,
  SAMPLE_NAMES,
  sampleValues,
  type FieldValues,
  type TemplateField,
} from "./fields";
import { inspectPdf, sha256Hex, stampAgreement } from "./stamp";

// A 1×1 transparent PNG.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const values: FieldValues = {
  effectiveDate: "2027-03-03",
  rateBp: 1250,
  tierName: "Gold",
  companyName: "Acme Roofing",
  rep: { name: "Sal Rep", date: "2027-02-20" },
  owner: { name: null, title: null, date: null },
};

const box = (over: Partial<TemplateField>): TemplateField => ({
  id: "f",
  type: "rate",
  page: 0,
  x: 0.1,
  y: 0.1,
  w: 0.2,
  h: 0.03,
  ...over,
});

async function blankPdf(pages = 1, rotate = 0) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([612, 792]).setRotation(degrees(rotate));
  return doc.save();
}

describe("agreement boxes", () => {
  it("writes dates the way the template needs them", () => {
    expect(formatDate("2027-03-03")).toBe("March 3, 2027");
    expect(formatDate("2027-03-03", "month_day")).toBe("March 3");
    expect(formatDate("2027-12-31", "numeric")).toBe("12/31/2027");
  });

  it("fills each box from the agreement, and leaves unsigned ones empty", () => {
    expect(fieldText(box({ type: "rate" }), values)).toBe("12.5");
    expect(fieldText(box({ type: "effective_date", format: "month_day" }), values)).toBe("March 3");
    expect(fieldText(box({ type: "name", signer: "rep" }), values)).toBe("Sal Rep");
    expect(fieldText(box({ type: "date", signer: "rep" }), values)).toBe("February 20, 2027");
    expect(fieldText(box({ type: "name", signer: "owner" }), values)).toBeNull();
    expect(fieldText(box({ type: "company_name" }), values)).toBe("Acme Roofing");
  });

  it("is ready once both signatures have a box", () => {
    expect(fieldsReady([{ type: "signature", signer: "rep" }])).toBe(false);
    expect(
      fieldsReady([
        { type: "signature", signer: "rep" },
        { type: "signature", signer: "owner" },
      ]),
    ).toBe(true);
  });

  it("refuses boxes off the page or without the right signer", () => {
    expect(fieldsSchema.safeParse([box({ x: 0.9, w: 0.2 })]).success).toBe(false);
    expect(fieldsSchema.safeParse([box({ type: "signature" })]).success).toBe(false);
    expect(fieldsSchema.safeParse([box({ type: "title", signer: "rep" })]).success).toBe(false);
    expect(fieldsSchema.safeParse([box({ type: "signature", signer: "owner" })]).success).toBe(true);
  });

  it("keeps a moved box on the page", () => {
    expect(clampField(box({ x: 0.95, y: -0.2 }))).toMatchObject({ x: 0.8, y: 0 });
  });
});

describe("agreement PDFs", () => {
  it("reads page sizes, and refuses turned pages and non-PDFs", async () => {
    expect(await inspectPdf(await blankPdf(2))).toEqual({
      pages: [
        { w: 612, h: 792 },
        { w: 612, h: 792 },
      ],
    });
    expect(await inspectPdf(await blankPdf(1, 90))).toHaveProperty("error");
    expect(await inspectPdf(new TextEncoder().encode("not a pdf"))).toHaveProperty("error");
  });

  it("fills in the boxes and adds the signing record", async () => {
    const out = await stampAgreement({
      template: await blankPdf(),
      fields: [box({ type: "rate" }), box({ id: "s", type: "signature", signer: "rep", y: 0.5, h: 0.05 })],
      values: { ...values, rep: { name: "Zoë Ñúñez 李", date: "2027-02-20" } },
      signatures: { rep: PNG },
      record: { heading: "Signing record", lines: ["Signed by Zoë Ñúñez 李", "", "x ".repeat(400)] },
    });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(sha256Hex(out)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("makes a sample with today's date, sample names and written signatures", async () => {
    const v = sampleValues("2027-01-05", "Acme Roofing");
    expect(fieldText(box({ type: "name", signer: "rep" }), v)).toBe("Sample Contractor");
    expect(fieldText(box({ type: "date", signer: "owner" }), v)).toBe("January 5, 2027");
    expect(fieldText(box({ type: "effective_date" }), v)).toBe("January 5, 2027");
    const out = await stampAgreement({
      template: await blankPdf(),
      fields: [box({ type: "signature", signer: "rep", h: 0.05 }), box({ id: "o", type: "signature", signer: "owner", y: 0.5, h: 0.05 })],
      values: v,
      signatures: {},
      signatureText: SAMPLE_NAMES,
    });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });
});
