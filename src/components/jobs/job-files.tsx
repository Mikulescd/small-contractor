"use client";

import { ChevronLeftIcon, ChevronRightIcon, FileTextIcon, Trash2Icon, XIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { deleteJobFile } from "@/app/(app)/jobs/file-actions";
import { FormMessage } from "@/components/form-field";
import { LocalTime } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/files/rules";
import type { JobDocument, JobPhoto } from "@/lib/jobs/files";

type Props = {
  photos: JobPhoto[];
  documents: JobDocument[];
  names: Record<string, string>;
  myUserId: string;
  isStaff: boolean;
};

/** Photo grid with a full-screen viewer, plus the document list. */
export function JobFiles({ photos, documents, names, myUserId, isStaff }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const canDelete = (uploadedBy: string | null) => isStaff || uploadedBy === myUserId;
  const who = (id: string | null) => (id ? (names[id] ?? "Someone") : "Someone");
  const current = openIndex !== null ? photos[openIndex] : null;

  function open(i: number) {
    setError(null);
    setOpenIndex(i);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  function step(delta: number) {
    setOpenIndex((i) => (i === null ? i : (i + delta + photos.length) % photos.length));
  }
  function remove(fileId: string, what: string, after?: () => void) {
    if (!window.confirm(`Delete this ${what}? This can't be undone.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteJobFile(fileId);
      if (result?.error) setError(result.error);
      else after?.();
    });
  }

  return (
    <div className="grid gap-4">
      {photos.length === 0 && documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos or documents yet.</p>
      ) : null}
      {error && openIndex === null ? <FormMessage tone="error">{error}</FormMessage> : null}

      {photos.length ? (
        <ul aria-label="Photos" className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => open(i)}
                aria-label={`Photo ${i + 1} of ${photos.length}, by ${who(p.uploadedBy)}`}
                className="block aspect-square w-full overflow-hidden rounded-lg bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {p.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs; nothing to optimize
                  <img src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {documents.length ? (
        <ul aria-label="Documents" className="divide-y rounded-xl border">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-2 pr-1">
              <a
                href={d.url ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-muted/50"
              >
                <FileTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{d.fileName ?? "Document"}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[formatBytes(d.sizeBytes), who(d.uploadedBy)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </a>
              {canDelete(d.uploadedBy) ? (
                <button
                  type="button"
                  aria-label={`Delete ${d.fileName ?? "document"}`}
                  disabled={pending}
                  onClick={() => remove(d.id, "document")}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2Icon className="size-5" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <dialog
        ref={dialog}
        aria-label="Photo viewer"
        onClose={() => setOpenIndex(null)}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
      >
        {current ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2 p-2">
              <p className="min-w-0 truncate px-2 text-sm">
                {openIndex! + 1} / {photos.length} · {who(current.uploadedBy)} · <LocalTime iso={current.createdAt} />
              </p>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <XIcon className="size-6" aria-hidden />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center">
              {current.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs; nothing to optimize
                <img src={current.url} alt={`Photo ${openIndex! + 1}`} className="max-h-full max-w-full object-contain" />
              ) : (
                <p>This photo couldn&apos;t be loaded.</p>
              )}
              {photos.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous photo"
                    className="absolute left-2 inline-flex size-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
                  >
                    <ChevronLeftIcon className="size-7" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next photo"
                    className="absolute right-2 inline-flex size-12 items-center justify-center rounded-full bg-black/50 hover:bg-black/70"
                  >
                    <ChevronRightIcon className="size-7" aria-hidden />
                  </button>
                </>
              ) : null}
            </div>
            <div className="grid gap-2 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              {error ? <p className="text-sm text-red-300">{error}</p> : null}
              {canDelete(current.uploadedBy) ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="touch"
                  disabled={pending}
                  onClick={() => remove(current.id, "photo", close)}
                  className="bg-red-600 text-white hover:bg-red-700"
                >
                  <Trash2Icon aria-hidden />
                  Delete photo
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
