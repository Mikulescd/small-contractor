import { createHash } from "node:crypto";

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

import { fieldText, type FieldValues, type Signer, type TemplateField } from "./fields";

export type PageSize = { w: number; h: number };

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Checks an uploaded PDF and returns its page sizes. Templates need upright pages (boxes are placed
 * on them); an attached signed copy (`allowTurned`) doesn't.
 */
export async function inspectPdf(
  bytes: Uint8Array,
  { allowTurned = false } = {},
): Promise<{ pages: PageSize[] } | { error: string }> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes);
  } catch {
    return { error: "This PDF can't be read. If it has a password, save a copy without one and upload that." };
  }
  const pages = doc.getPages();
  if (pages.length === 0 || pages.length > 50) return { error: "The PDF needs 1 to 50 pages." };
  if (!allowTurned && pages.some((p) => p.getRotation().angle % 360 !== 0)) {
    return { error: "This PDF has turned pages. Save it with the pages upright, then upload it again." };
  }
  return { pages: pages.map((p) => ({ w: p.getCropBox().width, h: p.getCropBox().height })) };
}

/** Swaps characters the built-in font can't draw for "?", so an unusual name can't break signing. */
export function drawable(font: PDFFont, text: string): string {
  return [...text]
    .map((ch) => {
      try {
        font.encodeText(ch);
        return ch;
      } catch {
        return "?";
      }
    })
    .join("");
}

export function rectOf(page: PDFPage, f: Pick<TemplateField, "x" | "y" | "w" | "h">) {
  const box = page.getCropBox();
  return {
    x: box.x + f.x * box.width,
    y: box.y + (1 - f.y - f.h) * box.height,
    w: f.w * box.width,
    h: f.h * box.height,
  };
}

export function drawFitted(
  page: PDFPage,
  font: PDFFont,
  raw: string,
  r: { x: number; y: number; w: number; h: number },
  maxSize = 12,
) {
  const text = drawable(font, raw);
  let size = Math.min(r.h * 0.75, maxSize);
  while (size > 5 && font.widthOfTextAtSize(text, size) > r.w - 2) size -= 0.5;
  page.drawText(text, { x: r.x + 1, y: r.y + (r.h - size) / 2 + size * 0.2, size, font, color: rgb(0, 0, 0) });
}

export function pngBytes(dataUrl: string): Uint8Array {
  return Uint8Array.from(Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64"));
}

export type StampInput = {
  template: Uint8Array;
  fields: TemplateField[];
  values: FieldValues;
  signatures: Partial<Record<Signer, string>>;
  /** For a preview: a name written in slanted type where there's no signature image. */
  signatureText?: Partial<Record<Signer, string>>;
  /** Lines for the signing record added as the last page. Omit for a preview. */
  record?: { heading: string; lines: string[] };
};

/** The template with every box filled in. The template's own content is never changed. */
export async function stampAgreement(input: StampInput): Promise<Uint8Array> {
  const doc = await PDFDocument.load(input.template);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const slanted = input.signatureText ? await doc.embedFont(StandardFonts.HelveticaOblique) : null;
  const pages = doc.getPages();
  const images = new Map<Signer, Awaited<ReturnType<PDFDocument["embedPng"]>>>();
  for (const [signer, url] of Object.entries(input.signatures) as [Signer, string][]) {
    images.set(signer, await doc.embedPng(pngBytes(url)));
  }

  for (const f of input.fields) {
    const page = pages[f.page];
    if (!page) continue;
    const r = rectOf(page, f);
    if (f.type === "signature") {
      const image = f.signer ? images.get(f.signer) : undefined;
      const sample = f.signer ? input.signatureText?.[f.signer] : undefined;
      if (!image && sample && slanted) drawFitted(page, slanted, sample, r, 24);
      if (!image) continue;
      const scale = Math.min(r.w / image.width, r.h / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      page.drawImage(image, { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, width: w, height: h });
      continue;
    }
    const text = fieldText(f, input.values);
    if (text) drawFitted(page, font, text, r);
  }

  if (input.record) addRecordPage(doc, font, input.record);
  return doc.save();
}

export function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of drawable(font, text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function addRecordPage(doc: PDFDocument, font: PDFFont, record: { heading: string; lines: string[] }) {
  const margin = 54;
  let page = doc.addPage([612, 792]);
  let y = 792 - margin;
  page.drawText(drawable(font, record.heading), { x: margin, y, size: 16, font });
  y -= 30;
  for (const line of record.lines) {
    for (const part of line ? wrap(font, line, 10, 612 - margin * 2) : [""]) {
      if (y < margin) {
        page = doc.addPage([612, 792]);
        y = 792 - margin;
      }
      page.drawText(part, { x: margin, y, size: 10, font });
      y -= 14;
    }
  }
}
