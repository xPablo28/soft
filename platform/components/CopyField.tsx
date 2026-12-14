"use client";

import { useState } from "react";
import { ui } from "@/lib/ui";

export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex gap-2">
      <input readOnly value={value} aria-label={label} className={`${ui.input} font-mono text-xs`} onFocus={(event) => event.currentTarget.select()} />
      <button type="button" onClick={copy} className={ui.btnSecondary}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}
