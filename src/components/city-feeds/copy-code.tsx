"use client";
// Read-only code box with a Copy button (the iframe code of the city widget). Works without script too: the text
// can be selected by hand.
import { useState } from "react";

export function CopyCode({ id, code, label }: { id: string; code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="city-feeds__code">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="ui-btn ui-btn--secondary ui-btn--sm"
        onClick={() => {
          void navigator.clipboard?.writeText(code).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            },
            () => setCopied(false),
          );
        }}
      >
        {copied ? "Copied" : "Copy code"}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? "Code copied" : ""}
      </span>
    </div>
  );
}
