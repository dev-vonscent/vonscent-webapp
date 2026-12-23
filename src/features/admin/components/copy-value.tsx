"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";

/**
 * Утга (утас, и-мэйл)-ын хажуугийн хуулах товч. Дүрс 14px, дарагдах талбар
 * `before`-оор 44px (WCAG 2.5.8) — `CopyRow`-той ижил арга.
 */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = React.useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked — the value is on screen and selectable.
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      className="text-muted-foreground hover:text-foreground relative shrink-0 transition-colors before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:content-['']"
      aria-label={copied ? `${label} хуулагдлаа` : `${label} хуулах`}
    >
      {copied ? (
        <Check className="text-success size-3.5" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </button>
  );
}
