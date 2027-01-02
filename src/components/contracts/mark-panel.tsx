"use client";

import { Dancing_Script } from "next/font/google";
import { useEffect, useRef, useState } from "react";

import { SignaturePad } from "@/components/agreements/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BoxKind } from "@/lib/contracts/owner-boxes";
import { cn } from "@/lib/utils";

const signatureFont = Dancing_Script({ subsets: ["latin"], weight: "700", display: "swap" });

type Props = {
  /** The box being signed; null keeps the panel closed. */
  box: { kind: BoxKind; label: string } | null;
  /** What Type starts with: the printed name, or its initials. */
  typedDefault: string;
  onApply: (dataUrl: string) => void;
  onClose: () => void;
};

/** A typed name drawn in the signature font, as a PNG the same shape as a drawn one. */
async function typedPng(text: string, kind: BoxKind): Promise<string> {
  const family = signatureFont.style.fontFamily;
  // Load only the signature font itself: its backup face uses a font most phones don't have, and
  // asking for both fails there. If it still can't load, write the name anyway.
  const primary = family.split(",")[0]!.trim();
  try {
    await Promise.race([document.fonts.load(`700 80px ${primary}`), new Promise((done) => setTimeout(done, 3000))]);
  } catch {
    // Drawn in whichever font the browser has.
  }
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  let size = kind === "initials" ? 130 : 110;
  do {
    ctx.font = `700 ${size}px ${family}`;
    size -= 4;
  } while (ctx.measureText(text).width > canvas.width - 40 && size > 20);
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  return canvas.toDataURL("image/png");
}

/**
 * Opens over the contract when a box is tapped: draw the signature (or initials), or type it and
 * it's written in a signature style. A sheet from the bottom on a phone, a box in the middle on a
 * computer.
 */
export function MarkPanel({ box, typedDefault, onApply, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<"draw" | "type">("draw");
  const [drawn, setDrawn] = useState<string | null>(null);
  const [typed, setTyped] = useState(typedDefault);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (box && !dialog.open) dialog.showModal();
    if (!box && dialog.open) dialog.close();
  }, [box]);

  const word = box?.kind === "initials" ? "initials" : "signature";

  async function apply() {
    if (!box) return;
    if (method === "draw") {
      if (!drawn) return setError(`Draw your ${word} first.`);
      return onApply(drawn);
    }
    const text = typed.trim();
    if (!text) return setError(`Type your ${word} first.`);
    try {
      onApply(await typedPng(text.slice(0, 60), box.kind));
    } catch {
      setError("Couldn't make the signature. Try drawing it instead.");
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="mark-panel-heading"
      onClose={onClose}
      className={cn(
        // A sheet fixed to the bottom of a phone screen; scrolls if the screen is short.
        "fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-background p-0",
        "text-foreground shadow-xl backdrop:bg-black/50",
        "sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-2xl",
      )}
    >
      {box ? (
        <div className="grid gap-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <h2 id="mark-panel-heading" className="text-lg font-semibold">
            {box.label}
          </h2>
          <div role="group" aria-label="How to sign" className="grid grid-cols-2 gap-2">
            {(["draw", "type"] as const).map((m) => (
              <Button
                key={m}
                type="button"
                size="touch"
                variant={method === m ? "default" : "outline"}
                aria-pressed={method === m}
                onClick={() => {
                  setMethod(m);
                  setError(null);
                }}
              >
                {m === "draw" ? "Draw" : "Type"}
              </Button>
            ))}
          </div>
          {method === "draw" ? (
            <SignaturePad
              label={`${box.kind === "initials" ? "Initials" : "Signature"} pad. Draw with your finger.`}
              clearLabel="Clear"
              onChange={(next) => {
                setDrawn(next);
                setError(null);
              }}
            />
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="mark-typed">{box.kind === "initials" ? "Your initials" : "Your name"}</Label>
              <Input
                id="mark-typed"
                value={typed}
                maxLength={60}
                autoComplete="off"
                onChange={(e) => {
                  setTyped(e.target.value);
                  setError(null);
                }}
              />
              <p
                aria-hidden
                className={cn(
                  signatureFont.className,
                  "flex aspect-[3/1] w-full items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-white px-3 text-4xl font-bold text-black",
                )}
              >
                {typed.trim() || " "}
              </p>
            </div>
          )}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="touch" variant="outline" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <Button type="button" size="touch" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
