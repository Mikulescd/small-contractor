"use client";

import { useId, useRef, useState, useTransition } from "react";

import { saveTextWording } from "@/app/(app)/settings/crew-actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AUDIENCE_LABELS,
  DEFAULT_TEXTS,
  fillText,
  MAX_TEXT_LENGTH,
  SAMPLE_DETAILS,
  TEXT_DETAILS,
  type TextAudience,
} from "@/lib/schedule/texts";

/** Edits one message, with buttons for the job details and a sample of the result. */
export function TextWording({ audience, saved, companyName }: { audience: TextAudience; saved: string; companyName: string }) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(saved);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const title = AUDIENCE_LABELS[audience];

  function change(next: string) {
    setText(next);
    setMessage(null);
  }

  /** Puts the detail where the cursor is. */
  function insert(detail: string) {
    const start = box.current?.selectionStart ?? text.length;
    const end = box.current?.selectionEnd ?? text.length;
    change(`${text.slice(0, start)}{${detail}}${text.slice(end)}`);
    const cursor = start + detail.length + 2;
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(cursor, cursor);
    });
  }

  function save() {
    startTransition(async () => {
      const result = await saveTextWording(audience, text);
      setMessage(result ? { tone: "error", text: result.error } : { tone: "success", text: "Saved." });
    });
  }

  return (
    <section aria-label={title} className="grid grid-cols-1 gap-3 rounded-xl border p-4">
      <Label htmlFor={id} className="text-base">
        {title}
      </Label>
      <Textarea ref={box} id={id} value={text} maxLength={MAX_TEXT_LENGTH} rows={5} onChange={(e) => change(e.target.value)} />
      <div role="group" aria-label="Add a job detail" className="flex flex-wrap gap-2">
        {TEXT_DETAILS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => insert(d)}
            className="min-h-11 rounded-full border px-3 text-sm hover:bg-muted"
          >
            + {d}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-1">
        <p className="text-sm font-medium">Sample</p>
        <p role="group" aria-label="Sample" className="rounded-lg bg-muted/50 p-3 text-sm break-words whitespace-pre-wrap">
          {fillText(text, { ...SAMPLE_DETAILS, "company name": companyName })}
        </p>
      </div>
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <Button type="button" size="touch" disabled={pending || text === saved} onClick={save}>
        {pending ? "Saving…" : "Save wording"}
      </Button>
      {text !== DEFAULT_TEXTS[audience] ? (
        <Button type="button" variant="ghost" size="touch" disabled={pending} onClick={() => change(DEFAULT_TEXTS[audience])}>
          Restore original wording
        </Button>
      ) : null}
    </section>
  );
}
