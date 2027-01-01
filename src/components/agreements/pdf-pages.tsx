"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import type { PageSize } from "@/lib/agreements/stamp";

type Props = {
  /** Same-site address of the PDF (it's read with the visitor's login). */
  url: string;
  pages: PageSize[];
  /** Drawn over each page, positioned in percent of the page. */
  overlay?: (page: number) => ReactNode;
};

type PdfModule = typeof import("pdfjs-dist");
let pdfjs: Promise<PdfModule> | null = null;

/** Loads pdf.js once, only in the browser. */
function loadPdfjs(): Promise<PdfModule> {
  pdfjs ??= import("pdfjs-dist");
  return pdfjs;
}

/**
 * Each viewer gets its own worker and closes it when it goes away. A shared one would be shut down
 * by one viewer closing just as another (say, a preview replacing the box editor) starts using it.
 */
function newWorkerPort(): Worker {
  return new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
}

/** The PDF's pages, one under the other, as wide as the screen allows. */
export function PdfPages({ url, pages, overlay }: Props) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      try {
        const lib = await loadPdfjs();
        if (cancelled) return;
        const port = newWorkerPort();
        const worker = lib.PDFWorker.create({ port });
        const task = lib.getDocument({ url, worker });
        destroy = () => {
          void task.destroy().finally(() => {
            worker.destroy();
            port.terminate();
          });
        };
        const doc = await task.promise;
        for (let i = 0; i < doc.numPages && !cancelled; i++) {
          const canvas = canvases.current[i];
          if (!canvas) continue;
          const page = await doc.getPage(i + 1);
          const base = page.getViewport({ scale: 1 });
          const width = Math.min(canvas.parentElement?.clientWidth ?? 600, 1000) * Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: width / base.width });
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          await page.render({ canvas, viewport }).promise;
        }
        if (!cancelled) setLoading(false);
      } catch (e) {
        console.error("PDF failed to show:", e);
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [url]);

  return (
    <div className="grid gap-3" aria-busy={loading}>
      {error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          The document couldn&apos;t be shown. Refresh the page to try again.
        </p>
      ) : null}
      {pages.map((size, i) => (
        <div
          key={i}
          className="relative w-full overflow-hidden rounded-md border bg-white shadow-sm [container-type:size]"
          style={{ aspectRatio: `${size.w} / ${size.h}` }}
          aria-label={`Page ${i + 1} of ${pages.length}`}
          role="group"
        >
          <canvas
            ref={(el) => {
              canvases.current[i] = el;
            }}
            className="absolute inset-0 size-full"
            aria-hidden
          />
          {overlay ? <div className="absolute inset-0">{overlay(i)}</div> : null}
        </div>
      ))}
    </div>
  );
}

/** A run of text on a page, in fractions of the page from the top left (y is the top). */
export type PdfTextItem = { str: string; x: number; y: number; w: number; h: number };

/** Every page's text with its position, for suggesting where boxes go. Browser only. */
export async function readPdfText(url: string): Promise<PdfTextItem[][]> {
  const lib = await loadPdfjs();
  const port = newWorkerPort();
  const worker = lib.PDFWorker.create({ port });
  const task = lib.getDocument({ url, worker });
  try {
    const doc = await task.promise;
    const pages: PdfTextItem[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push(
        content.items.flatMap((item) => {
          if (!("str" in item) || !item.str.trim()) return [];
          const [, , , , e, f] = item.transform as number[];
          return [{ str: item.str, x: e! / width, y: 1 - (f! + item.height) / height, w: item.width / width, h: item.height / height }];
        }),
      );
    }
    return pages;
  } finally {
    await task.destroy();
    worker.destroy();
    port.terminate();
  }
}
