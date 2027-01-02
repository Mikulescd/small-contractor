// @vitest-environment node
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { canonicalJson, fillDocument, finishDocument, nextSigner } from "./document-pdf";
import { contractSampleValues, type ContractField } from "./fields";

const company = { name: "Acme LLC", address: null, phone: null, email: null, license: null, warrantyUrl: null };
const box = (f: Partial<ContractField> & Pick<ContractField, "key">): ContractField => ({ id: "a", page: 0, x: 0.1, y: 0.1, w: 0.3, h: 0.03, ...f });

async function pdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([612, 792]);
  return doc.save();
}

describe("fillDocument", () => {
  it("joins the contracts and keeps signing boxes, with pages counted across the whole PDF", async () => {
    const values = contractSampleValues("2027-03-05", company, []);
    const out = await fillDocument(
      [
        { bytes: await pdf(2), fields: [box({ key: "claim_number" }), box({ id: "s", key: "owner1_signature", page: 1 })] },
        { bytes: await pdf(1), fields: [box({ id: "d", key: "owner1_date" }), box({ id: "c", key: "company_name" })] },
      ],
      values,
    );
    expect(out.pages).toHaveLength(3);
    expect((await PDFDocument.load(out.pdf)).getPageCount()).toBe(3);
    expect(out.fields.map((f) => [f.id, f.key, f.page])).toEqual([
      ["0-s", "owner1_signature", 1],
      ["1-d", "owner1_date", 2],
    ]);
  });

  it("finishes with the signing record on a last page", async () => {
    const values = contractSampleValues("2027-03-05", company, []);
    const filled = await fillDocument([{ bytes: await pdf(1), fields: [box({ key: "owner1_signature" })] }], values);
    const done = await finishDocument({
      filled: filled.pdf,
      fields: filled.fields,
      values,
      signatures: {},
      initials: {},
      record: { heading: "Signing record", lines: ["Signed"] },
    });
    expect((await PDFDocument.load(done)).getPageCount()).toBe(2);
  });

  it("stamps each owner box's own picture, and the signer's one picture where a box has none", async () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const values = contractSampleValues("2027-03-05", company, []);
    const boxes = [box({ id: "s1", key: "owner1_signature" }), box({ id: "s2", key: "owner1_signature", y: 0.5 })];
    const filled = await fillDocument([{ bytes: await pdf(1), fields: boxes }], values);
    const images = async (marks: Record<string, string>) => {
      const done = await finishDocument({
        filled: filled.pdf,
        fields: filled.fields,
        values,
        signatures: { owner1: png },
        initials: {},
        marks,
        record: { heading: "Signing record", lines: [] },
      });
      const page = (await PDFDocument.load(done)).getPage(0);
      // Distinct pictures drawn on the page (each draw gets its own name).
      const xobjects = page.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
      return new Set(xobjects?.values().map(String)).size;
    };
    expect(await images({})).toBe(1);
    expect(await images({ "0-s2": png })).toBe(2);
    expect(await images({ "0-s1": png, "0-s2": png })).toBe(2);
  });
});

describe("signing order", () => {
  it("goes Owner 1, Owner 2, rep, company", () => {
    expect(nextSigner(true, [])).toBe("owner1");
    expect(nextSigner(true, ["owner1"])).toBe("owner2");
    expect(nextSigner(false, ["owner1"])).toBe("rep");
    expect(nextSigner(false, ["owner1", "rep"])).toBe("company");
    expect(nextSigner(false, ["owner1", "rep", "company"])).toBeNull();
  });
});

it("compares details the same whatever order their keys are in", () => {
  expect(canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: null } })).toBe(canonicalJson({ a: { c: null, d: [2, { x: 2, y: 1 }] }, b: 1 }));
  expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: 2 }));
});
