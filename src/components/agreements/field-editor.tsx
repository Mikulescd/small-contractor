"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { saveTemplateFields } from "@/app/(app)/settings/agreement-actions";
import { FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  clampField,
  DATE_FORMAT_LABELS,
  DATE_FORMATS,
  defaultSize,
  FIELD_CHOICES,
  fieldLabel,
  fieldsReady,
  type DateFormat,
  type TemplateField,
} from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";
import { cn } from "@/lib/utils";

import { PdfPages } from "./pdf-pages";

type Props = {
  templateId: string;
  pdfUrl: string;
  pages: PageSize[];
  fields: TemplateField[];
  /** Agreements were sent with it: show the boxes, but they can't change. */
  locked: boolean;
};

type Drag = { id: string; mode: "move" | "resize"; x: number; y: number; start: TemplateField; rect: DOMRect };

const hasFormat = (f: Pick<TemplateField, "type">) => f.type === "effective_date" || f.type === "date";

export function boxColor(f: Pick<TemplateField, "signer">) {
  if (f.signer === "rep") return "border-blue-600 bg-blue-500/15 text-blue-900";
  if (f.signer === "owner") return "border-emerald-600 bg-emerald-500/15 text-emerald-900";
  return "border-amber-600 bg-amber-400/20 text-amber-900";
}

export function FieldEditor({ templateId, pdfUrl, pages, fields: initial, locked }: Props) {
  const [fields, setFields] = useState(initial);
  const [choice, setChoice] = useState("");
  const [format, setFormat] = useState<DateFormat>("long");
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const drag = useRef<Drag | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const armed = FIELD_CHOICES.find((c) => c.key === choice);
  const current = fields.find((f) => f.id === selected);

  function update(next: TemplateField[]) {
    setFields(next);
    setDirty(true);
    setMessage(null);
  }

  /** A real sample PDF of the boxes as they are now, saved or not. */
  async function preview() {
    setMessage(null);
    setPreviewing(true);
    try {
      const response = await fetch(`/settings/agreements/${templateId}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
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

  function place(page: number, e: React.PointerEvent<HTMLDivElement>) {
    if (!armed || locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = defaultSize(armed.type);
    const box = clampField({
      id: crypto.randomUUID().slice(0, 8),
      type: armed.type,
      signer: armed.signer,
      page,
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height - size.h / 2,
      ...size,
      ...(hasFormat(armed) ? { format } : {}),
    });
    update([...fields, box]);
    setSelected(box.id);
    setChoice("");
  }

  function startDrag(f: TemplateField, mode: Drag["mode"], e: React.PointerEvent<HTMLElement>) {
    e.stopPropagation();
    setSelected(f.id);
    if (locked) return;
    const overlay = e.currentTarget.closest("[data-page-overlay]");
    if (!overlay) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: f.id, mode, x: e.clientX, y: e.clientY, start: f, rect: overlay.getBoundingClientRect() };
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
    update(fields.map((f) => (f.id === d.id ? clampField(next) : f)));
  }

  function save() {
    startTransition(async () => {
      const result = await saveTemplateFields(templateId, fields);
      if (result?.error) setMessage({ tone: "error", text: result.error });
      else {
        setDirty(false);
        setMessage({ tone: "success", text: "Boxes saved." });
      }
    });
  }

  const ready = fieldsReady(fields);
  return (
    <div className="grid gap-4">
      {previewUrl ? (
        <section aria-label="Sample preview" className="grid gap-3">
          <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
            A sample with today&apos;s date and the names Sample Contractor and Sample Owner, written where the signatures
            go. {dirty ? "Your box changes aren't saved yet." : null}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="touch" onClick={closePreview}>
              Back to boxes
            </Button>
            <a href={previewUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "touch" })}>
              Full size
            </a>
          </div>
          <PdfPages url={previewUrl} pages={pages} />
          <Button type="button" size="touch" onClick={closePreview}>
            Back to boxes
          </Button>
        </section>
      ) : null}
      {previewUrl ? null : locked ? (
        <FormMessage tone="success">
          Agreements were sent with this template, so its boxes can&apos;t change. To change them, upload the PDF again in
          Sales settings.
        </FormMessage>
      ) : (
        <div className="grid gap-3 rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">
            Pick a box, then tap the page where it goes. Drag a box to move it, and drag its corner to resize it.
          </p>
          <SelectField id="boxChoice" label="Add a box" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Choose a box…</option>
            {FIELD_CHOICES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </SelectField>
          {armed && hasFormat(armed) ? (
            <SelectField
              id="boxFormat"
              label="Date looks like"
              value={format}
              onChange={(e) => setFormat(e.target.value as DateFormat)}
            >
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
        {(["rep", "owner"] as const).map((s) => {
          const has = fields.some((f) => f.type === "signature" && f.signer === s);
          const Icon = has ? CheckIcon : XIcon;
          return (
            <li key={s} className={cn("flex gap-2", !has && "text-muted-foreground")}>
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {s === "rep" ? "A box for the sales rep's signature" : "A box for the owner's signature"}
            </li>
          );
        })}
      </ul>

      {previewUrl ? null : (
      <PdfPages
        url={pdfUrl}
        pages={pages}
        overlay={(page) => (
          <div
            data-page-overlay
            className={cn("absolute inset-0", armed && !locked && "cursor-crosshair")}
            onPointerDown={(e) => place(page, e)}
          >
            {fields
              .filter((f) => f.page === page)
              .map((f) => (
                <div
                  key={f.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${fieldLabel(f)} box`}
                  aria-pressed={selected === f.id}
                  className={cn(
                    "absolute touch-none overflow-hidden rounded-sm border-2 text-[10px] leading-tight select-none",
                    boxColor(f),
                    selected === f.id && "ring-2 ring-ring",
                  )}
                  style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}
                  onPointerDown={(e) => startDrag(f, "move", e)}
                  onPointerMove={moveDrag}
                  onPointerUp={() => (drag.current = null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelected(f.id);
                  }}
                >
                  <span className="block truncate px-0.5">{fieldLabel(f)}</span>
                  {selected === f.id && !locked ? (
                    <span
                      aria-hidden
                      className="absolute right-0 bottom-0 size-4 cursor-se-resize bg-foreground/70"
                      onPointerDown={(e) => startDrag(f, "resize", e)}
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
          <p className="font-medium">{fieldLabel(current)}</p>
          {hasFormat(current) ? (
            <SelectField
              id="selectedFormat"
              label="Date looks like"
              value={current.format ?? "long"}
              onChange={(e) =>
                update(fields.map((f) => (f.id === current.id ? { ...f, format: e.target.value as DateFormat } : f)))
              }
            >
              {DATE_FORMATS.map((d) => (
                <option key={d} value={d}>
                  {DATE_FORMAT_LABELS[d]}
                </option>
              ))}
            </SelectField>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => {
                update(fields.filter((f) => f.id !== current.id));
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
            <Button type="button" variant="outline" size="touch" disabled={previewing || fields.length === 0} onClick={preview}>
              {previewing ? "Making preview…" : "Preview"}
            </Button>
            {locked ? null : (
              <Button type="button" size="touch" disabled={pending || !dirty} onClick={save}>
                {pending ? "Saving…" : dirty ? "Save boxes" : "Saved"}
              </Button>
            )}
          </div>
          {!ready && !locked ? (
            <p className="text-sm text-muted-foreground">
              Agreements can be sent once there&apos;s a box for each signature.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
