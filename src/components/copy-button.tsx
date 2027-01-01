"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Copies text to the clipboard, saying so for a moment. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="touch"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setFailed(false);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setFailed(true);
        }
      }}
    >
      {copied ? "Copied" : failed ? "Select and copy it above" : label}
    </Button>
  );
}
