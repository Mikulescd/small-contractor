"use client";

import { MessageSquareTextIcon } from "lucide-react";
import { useState } from "react";

import { noteTextOpened } from "@/app/(app)/calendar/actions";
import { LocalTime } from "@/components/local-time";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatPhone } from "@/lib/contacts/format";
import { groupSmsHref, type TextAudience, type TextDraft } from "@/lib/schedule/texts";

const BUTTONS: Record<TextAudience, string> = { leaders: "Text sales rep and crew leader", crew: "Text crew" };

/** iPads call themselves Macs; both use Apple's Messages. */
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/** Buttons that open a ready-to-send group text about one visit. */
export function TextButtons({ drafts }: { drafts: TextDraft[] }) {
  const [open, setOpen] = useState<TextAudience | null>(null);
  const draft = drafts.find((d) => d.audience === open);
  if (drafts.length === 0) return null;
  if (draft) return <DraftPanel draft={draft} onClose={() => setOpen(null)} />;
  return (
    <div className="grid grid-cols-1 gap-2">
      {drafts.map((d) => (
        <div key={d.audience} className="grid grid-cols-1 gap-1">
          <Button type="button" variant="outline" size="touch" onClick={() => setOpen(d.audience)}>
            <MessageSquareTextIcon aria-hidden />
            {BUTTONS[d.audience]}
          </Button>
          <Opened opened={d.opened} />
        </div>
      ))}
    </div>
  );
}

function Opened({ opened }: { opened: TextDraft["opened"] }) {
  if (!opened) return null;
  return (
    <p className="text-sm break-words text-muted-foreground">
      Text opened by {opened.by}, <LocalTime iso={opened.at} />.
      {opened.stale ? <span className="font-medium text-foreground"> These work dates were changed after that.</span> : null}
    </p>
  );
}

/** Who gets it and what it says, before the messaging app opens. */
function DraftPanel({ draft, onClose }: { draft: TextDraft; onClose: () => void }) {
  const [copied, setCopied] = useState("");
  const phones = draft.recipients.flatMap((r) => (r.phone ? [r.phone] : []));
  const href = groupSmsHref(phones, draft.body, isApple());

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(done);
    } catch {
      setCopied("Couldn't copy. Press and hold the text to copy it.");
    }
  }

  return (
    <section aria-label={BUTTONS[draft.audience]} className="grid grid-cols-1 gap-3 rounded-lg bg-muted/50 p-3">
      <h3 className="font-medium">{BUTTONS[draft.audience]}</h3>
      {draft.recipients.length === 0 ? (
        <p className="text-sm">
          {draft.audience === "leaders"
            ? "Nobody else to text yet. Set the job's sales rep, or a crew with a leader."
            : "Nobody else is on this crew yet."}
        </p>
      ) : (
        <ul aria-label="Who gets it" className="grid grid-cols-1 gap-1 text-sm">
          {draft.recipients.map((r, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-3">
              <span className="min-w-0 break-words">{r.name}</span>
              {r.phone ? (
                <span className="text-muted-foreground">{formatPhone(r.phone)}</span>
              ) : (
                <span className="font-medium text-destructive">No phone number, won&apos;t get this</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p role="group" aria-label="Message" className="rounded-lg border bg-background p-3 text-sm break-words whitespace-pre-wrap">
        {draft.body}
      </p>
      {phones.length > 1 ? (
        <p className="text-sm text-muted-foreground">Everyone in the group text can see each other&apos;s numbers.</p>
      ) : null}
      {href ? (
        <>
          <a
            href={href}
            onClick={() => void noteTextOpened(draft.visitId, draft.audience)}
            className={buttonVariants({ size: "touch" })}
          >
            <MessageSquareTextIcon aria-hidden />
            Open text
          </a>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="touch" onClick={() => copy(draft.body, "Message copied.")}>
              Copy message
            </Button>
            <Button type="button" variant="outline" size="touch" onClick={() => copy(phones.join(", "), "Numbers copied.")}>
              Copy numbers
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {copied}
          </p>
        </>
      ) : null}
      <Opened opened={draft.opened} />
      <Button type="button" variant="ghost" size="touch" onClick={onClose}>
        Close
      </Button>
    </section>
  );
}
