"use client";

import { CheckIcon, SparklesIcon, XIcon } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";

import { FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { DATE_FORMAT_LABELS, DATE_FORMATS, type DateFormat } from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";
import { cn } from "@/lib/utils";

import { PdfPages } from "./pdf-pages";

/** A box on a template page. Positions are fractions of the page from the top left. */
export type Box = { id: string; page: number; x: number; y: number; w: number; h: number; format?: DateFormat };

/** One entry in the "Add a box" list. */
export type BoxChoice<T extends Box> = {
  key: string;
  label: string;
  /** Shown as a heading in the list. */
  group?: string;
  /** What the new box is, besides its place and size. */
  make: () => Omit<T, "id" | "page" | "x" | "y" | "w" | "h" | "format">;
  size: { w: number; h: number };
};

export type BoxEditorProps<T extends Box> = {
  pdfUrl: string;
  pages: PageSize[];
  boxes: T[];
  /** Documents were made from it: show the boxes, but they can't change. */
  locked: boolean;
  lockedNote: string;
  choices: BoxChoice<T>[];
  labelOf: (box: T) => string;
  colorOf: (box: T) => string;
  hasFormat: (box: Pick<T, "id"> & Partial<T>) => boolean;
  /** What's needed before it can be used, ticked off as boxes are added. */
  checklist: (boxes: T[]) => { label: string; done: boolean }[];
  notReadyNote: string;
  save: (boxes: T[]) => Promise<{ error: string } | undefined>;
  /** Where to POST { fields } for a sample PDF. */
  previewPath: string;
  previewNote: ReactNode;
  /** Suggests boxes to add, given the ones already placed. */
  suggest?: (boxes: T[]) => Promise<T[]>;
  /** More settings for the selected box. */
  panelExtra?: (box: T, change: (next: T) => void) => ReactNode;
};

type Drag<T> = { id: string; mode: "move" | "resize"; x: number; y: number; start: T; rect: DOMRect };

/** Keeps a box on its page after a move or resize. */
function clamp<T extends Box>(b: T): T {
  const w = Math.min(Math.max(b.w, 0.005), 1);
  const h = Math.min(Math.max(b.h, 0.005), 1);
  return { ...b, w, h, x: Math.min(Math.max(b.x, 0), 1 - w), y: Math.min(Math.max(b.y, 0), 1 - h) };
}

/** Place, move, resize and preview boxes on a template's pages. */
export function BoxEditor<T extends Box>(p: BoxEditorProps<T>) {
  const { locked } = p;
  const [boxes, setBoxes] = useState(p.boxes);
  const [choice, setChoice] = useState("");
  const [format, setFormat] = useState<DateFormat>("long");
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const drag = useRef<Drag<T> | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const armed = p.choices.find((c) => c.key === choice);
  const armedHasFormat = armed ? p.hasFormat({ id: "", ...armed.make() } as Pick<T, "id"> & Partial<T>) : false;
  const current = boxes.find((b) => b.id === selected);

  function update(next: T[]) {
    setBoxes(next);
    setDirty(true);
    setMessage(null);
  }

  /** A real sample PDF of the boxes as they are now, saved or not. */
  async function preview() {
    setMessage(null);
    setPreviewing(true);
    try {
      const response = await fetch(p.previewPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: boxes }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      setPreviewUrl((before) => {
        if (before) URL.revokeObjectURL(before);
        return url;
      });
      setSelected(null);
      window.scrollTo({ top: 0 });
    } catch {
      setMessage({ tone: "error", text: "Couldn't make the preview. Check your connection and try again." });
    } finally {
      setPreviewing(false);
    }
  }

  function closePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  }

  async function suggest() {
    if (!p.suggest) return;
    setMessage(null);
    setSuggesting(true);
    try {
      const added = await p.suggest(boxes);
      if (added.length) update([...boxes, ...added]);
      setMessage(
        added.length
          ? { tone: "success", text: `Added ${added.length} ${added.length === 1 ? "box" : "boxes"}. Check each one, then preview and save.` }
          : { tone: "success", text: "No more boxes to suggest. Add any others by hand." },
      );
    } catch {
      setMessage({ tone: "error", text: "Couldn't read the PDF's text. Place the boxes by hand." });
    } finally {
      setSuggesting(false);
    }
  }

  function place(page: number, e: React.PointerEvent<HTMLDivElement>) {
    if (!armed || locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = armed.size;
    const box = clamp({
      ...armed.make(),
      id: crypto.randomUUID().slice(0, 8),
      page,
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height - size.h / 2,
      ...size,
      ...(armedHasFormat ? { format } : {}),
    } as T);
    update([...boxes, box]);
    setSelected(box.id);
    setChoice("");
  }

  function startDrag(b: T, mode: Drag<T>["mode"], e: React.PointerEvent<HTMLElement>) {
    e.stopPropagation();
    setSelected(b.id);
    if (locked) return;
    const overlay = e.currentTarget.closest("[data-page-overlay]");
    if (!overlay) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: b.id, mode, x: e.clientX, y: e.clientY, start: b, rect: overlay.getBoundingClientRect() };
  }

  function moveDrag(e: React.PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / d.rect.width;
    const dy = (e.clientY - d.y) / d.rect.height;
    const next =
      d.mode === "move"
        ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
        : { ...d.start, w: Math.min(d.start.w + dx, 1 - d.start.x), h: Math.min(d.start.h + dy, 1 - d.start.y) };
    update(boxes.map((b) => (b.id === d.id ? clamp(next) : b)));
  }

  function save() {
    startTransition(async () => {
      const result = await p.save(boxes);
      if (result?.error) setMessage({ tone: "error", text: result.error });
      else {
        setDirty(false);
        setMessage({ tone: "success", text: "Boxes saved." });
      }
    });
  }

  const checklist = p.checklist(boxes);
  const ready = checklist.every((c) => c.done);
  const groups = [...new Set(p.choices.map((c) => c.group ?? ""))];
  return (
    <div className="grid grid-cols-1 gap-4">
      {previewUrl ? (
        <section aria-label="Sample preview" className="grid gap-3">
          <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
            {p.previewNote} {dirty ? "Your box changes aren't saved yet." : null}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="touch" onClick={closePreview}>
              Back to boxes
            </Button>
            <a href={previewUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "touch" })}>
              Full size
            </a>
          </div>
          <PdfPages url={previewUrl} pages={p.pages} />
          <Button type="button" size="touch" onClick={closePreview}>
            Back to boxes
          </Button>
        </section>
      ) : null}
      {previewUrl ? null : locked ? (
        <FormMessage tone="success">{p.lockedNote}</FormMessage>
      ) : (
        <div className="grid gap-3 rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">
            Pick a box, then tap the page where it goes. Drag a box to move it, and drag its corner to resize it.
          </p>
          {p.suggest ? (
            <Button type="button" variant="outline" size="touch" disabled={suggesting} onClick={suggest}>
              <SparklesIcon aria-hidden />
              {suggesting ? "Reading the PDF…" : "Suggest boxes"}
            </Button>
          ) : null}
          <SelectField id="boxChoice" label="Add a box" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Choose a box…</option>
            {groups.map((g) => {
              const options = p.choices
                .filter((c) => (c.group ?? "") === g)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ));
              return g ? (
                <optgroup key={g} label={g}>
                  {options}
                </optgroup>
              ) : (
                options
              );
            })}
          </SelectField>
          {armed && armedHasFormat ? (
            <SelectField id="boxFormat" label="Date looks like" value={format} onChange={(e) => setFormat(e.target.value as DateFormat)}>
              {DATE_FORMATS.map((d) => (
                <option key={d} value={d}>
                  {DATE_FORMAT_LABELS[d]}
                </option>
              ))}
            </SelectField>
          ) : null}
          {armed ? (
            <p role="status" className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium">
              Now tap the page where “{armed.label}” goes.
            </p>
          ) : null}
        </div>
      )}

      <ul className={cn("grid gap-1 text-sm", previewUrl && "hidden")} aria-label="Needed before sending">
        {checklist.map((c) => {
          const Icon = c.done ? CheckIcon : XIcon;
          return (
            <li key={c.label} className={cn("flex gap-2", !c.done && "text-muted-foreground")}>
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {c.label}
            </li>
          );
        })}
      </ul>

      {previewUrl ? null : (
        <PdfPages
          url={p.pdfUrl}
          pages={p.pages}
          overlay={(page) => (
            <div
              data-page-overlay
              className={cn("absolute inset-0", armed && !locked && "cursor-crosshair")}
              onPointerDown={(e) => place(page, e)}
            >
              {boxes
                .filter((b) => b.page === page)
                .map((b) => (
                  <div
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${p.labelOf(b)} box`}
                    aria-pressed={selected === b.id}
                    className={cn(
                      "absolute touch-none overflow-hidden rounded-sm border-2 text-[10px] leading-tight select-none",
                      p.colorOf(b),
                      selected === b.id && "ring-2 ring-ring",
                    )}
                    style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
                    onPointerDown={(e) => startDrag(b, "move", e)}
                    onPointerMove={moveDrag}
                    onPointerUp={() => (drag.current = null)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setSelected(b.id);
                    }}
                  >
                    <span className="block truncate px-0.5">{p.labelOf(b)}</span>
                    {selected === b.id && !locked ? (
                      <span
                        aria-hidden
                        className="absolute right-0 bottom-0 size-4 cursor-se-resize bg-foreground/70"
                        onPointerDown={(e) => startDrag(b, "resize", e)}
                        onPointerMove={moveDrag}
                        onPointerUp={() => (drag.current = null)}
                      />
                    ) : null}
                  </div>
                ))}
            </div>
          )}
        />
      )}

      {current && !locked && !previewUrl ? (
        <div className="sticky bottom-20 grid gap-3 rounded-xl border bg-background p-4 shadow-md md:bottom-4">
          <p className="font-medium">{p.labelOf(current)}</p>
          {p.hasFormat(current) ? (
            <SelectField
              id="selectedFormat"
              label="Date looks like"
              value={current.format ?? "long"}
              onChange={(e) => update(boxes.map((b) => (b.id === current.id ? { ...b, format: e.target.value as DateFormat } : b)))}
            >
              {DATE_FORMATS.map((d) => (
                <option key={d} value={d}>
                  {DATE_FORMAT_LABELS[d]}
                </option>
              ))}
            </SelectField>
          ) : null}
          {p.panelExtra?.(current, (next) => update(boxes.map((b) => (b.id === current.id ? next : b))))}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => {
                update(boxes.filter((b) => b.id !== current.id));
                setSelected(null);
              }}
            >
              Delete box
            </Button>
            <Button type="button" variant="outline" size="touch" onClick={() => setSelected(null)}>
              Done
            </Button>
          </div>
        </div>
      ) : null}

      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      {previewUrl ? null : (
        <div className="grid gap-2">
          <div className={cn("grid gap-2", !locked && "grid-cols-2")}>
            <Button type="button" variant="outline" size="touch" disabled={previewing || boxes.length === 0} onClick={preview}>
              {previewing ? "Making preview…" : "Preview"}
            </Button>
            {locked ? null : (
              <Button type="button" size="touch" disabled={pending || !dirty} onClick={save}>
                {pending ? "Saving…" : dirty ? "Save boxes" : "Saved"}
              </Button>
            )}
          </div>
          {!ready && !locked ? <p className="text-sm text-muted-foreground">{p.notReadyNote}</p> : null}
        </div>
      )}
    </div>
  );
}
