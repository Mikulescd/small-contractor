import "server-only";

import { PDFDocument } from "pdf-lib";

import type { PageSize } from "@/lib/agreements/stamp";

/** Page sizes as a viewer shows them (turned pages swap width and height), or why it can't be used. */
export async function warrantyPages(bytes: Uint8Array): Promise<{ pages: PageSize[] } | { error: string }> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes);
  } catch {
    return { error: "This PDF can't be read. If it has a password, save a copy without one and upload that." };
  }
  const pages = doc.getPages();
  if (pages.length === 0 || pages.length > 50) return { error: "The warranty needs 1 to 50 pages." };
  return {
    pages: pages.map((p) => {
      const { width, height } = p.getCropBox();
      const turned = Math.abs(p.getRotation().angle) % 180 === 90;
      return turned ? { w: height, h: width } : { w: width, h: height };
    }),
  };
}
