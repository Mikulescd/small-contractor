import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

import { addRecordPage, drawable, drawFitted, pngBytes, rectOf, wrap } from "@/lib/agreements/stamp";

import { contractFieldText, fieldKind, fieldSigner, type ContractField, type ContractSigner, type ContractValues } from "./fields";

type Rect = { x: number; y: number; w: number; h: number };

export type ContractStampInput = {
  template: Uint8Array;
  fields: ContractField[];
  values: ContractValues;
  /** PNG data URLs of each signer's signature and initials. */
  signatures: Partial<Record<ContractSigner, string>>;
  initials: Partial<Record<ContractSigner, string>>;
  /** PNG data URLs for single boxes by field id (owners sign each box); these win over the signer's one picture. */
  marks?: Record<string, string>;
  /** For a preview: names (and initials) written in slanted type where there's no image. */
  sampleText?: { signatures: Partial<Record<ContractSigner, string>>; initials: Partial<Record<ContractSigner, string>> };
  /** A last page saying who signed, when and how. */
  record?: { heading: string; lines: string[] };
};

/** Several lines inside the box, as large as fits (down to a small size), cut off at the bottom. */
function drawWrapped(page: PDFPage, font: PDFFont, raw: string, r: Rect) {
  const text = drawable(font, raw);
  let size = Math.min(11, r.h * 0.75);
  let lines: string[] = [];
  for (; size >= 5; size -= 0.5) {
    lines = text.split(/\r?\n/).flatMap((p) => (p ? wrap(font, p, size, r.w - 2) : [""]));
    if (lines.length * size * 1.2 <= r.h) break;
  }
  const lead = size * 1.2;
  lines.slice(0, Math.max(1, Math.floor(r.h / lead))).forEach((line, n) => {
    page.drawText(line, { x: r.x + 1, y: r.y + r.h - lead * (n + 1) + size * 0.25, size, font, color: rgb(0, 0, 0) });
  });
}

function drawMark(page: PDFPage, r: Rect, style: "x" | "dot") {
  const s = Math.min(r.w, r.h);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  if (style === "dot") {
    page.drawCircle({ x: cx, y: cy, size: s * 0.38, color: rgb(0, 0, 0) });
    return;
  }
  const d = s * 0.4;
  const thickness = Math.max(0.8, s * 0.12);
  page.drawLine({ start: { x: cx - d, y: cy - d }, end: { x: cx + d, y: cy + d }, thickness, color: rgb(0, 0, 0) });
  page.drawLine({ start: { x: cx - d, y: cy + d }, end: { x: cx + d, y: cy - d }, thickness, color: rgb(0, 0, 0) });
}

/** The template with every box filled in from the job. The template's own content is never changed. */
export async function stampContract(input: ContractStampInput): Promise<Uint8Array> {
  const doc = await PDFDocument.load(input.template);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const slanted = input.sampleText ? await doc.embedFont(StandardFonts.HelveticaOblique) : null;
  const pages = doc.getPages();
  const embed = async (urls: Partial<Record<ContractSigner, string>>) => {
    const out = new Map<ContractSigner, Awaited<ReturnType<PDFDocument["embedPng"]>>>();
    for (const [s, url] of Object.entries(urls) as [ContractSigner, string][]) out.set(s, await doc.embedPng(pngBytes(url)));
    return out;
  };
  const signatureImages = await embed(input.signatures);
  const initialImages = await embed(input.initials);
  const markImages = new Map<string, Awaited<ReturnType<PDFDocument["embedPng"]>>>();
  for (const [id, url] of Object.entries(input.marks ?? {})) markImages.set(id, await doc.embedPng(pngBytes(url)));

  for (const f of input.fields) {
    const page = pages[f.page];
    if (!page) continue;
    const r = rectOf(page, f);
    const kind = fieldKind(f);
    if (kind === "signature" || kind === "initials") {
      const signer = fieldSigner(f);
      if (!signer) continue;
      // Nobody signs for a second owner the job doesn't have.
      if (signer === "owner2" && !input.values.owner2) continue;
      const image = markImages.get(f.id) ?? (kind === "signature" ? signatureImages : initialImages).get(signer);
      if (image) {
        const scale = Math.min(r.w / image.width, r.h / image.height);
        const w = image.width * scale;
        const h = image.height * scale;
        page.drawImage(image, { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, width: w, height: h });
        continue;
      }
      const sample = input.sampleText?.[kind === "signature" ? "signatures" : "initials"][signer];
      if (sample && slanted) drawFitted(page, slanted, sample, r, 24);
      continue;
    }
    const text = contractFieldText(f, input.values);
    if (text === null) continue;
    if (kind === "mark") drawMark(page, r, f.mark ?? "x");
    else if (kind === "multiline") drawWrapped(page, font, text, r);
    else if (text) drawFitted(page, font, text, r);
  }
  if (input.record) addRecordPage(doc, font, input.record);
  return doc.save();
}
