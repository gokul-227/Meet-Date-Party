"use client";
// Scrolls a keyboard-focused element out from under the fixed top bar, bottom tab bar or RSVP bar on phones.
// Browsers only scroll on focus when the element is off screen, so a link half under the tab bar stayed hidden.
import { useEffect } from "react";
import { clearanceFor } from "@/lib/focus-clear";

function coveringBar(el: HTMLElement): HTMLElement | null {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
  for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) {
    if (y < 0 || y >= innerHeight) continue;
    let top = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!top || el.contains(top) || top.contains(el)) continue;
    while (top && !["fixed", "sticky"].includes(getComputedStyle(top).position)) top = top.parentElement;
    if (top && !top.contains(el)) return top;
  }
  return null;
}

export function FocusClear() {
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.matches?.(":focus-visible")) return; // keyboard focus only, never a tap
      for (let i = 0; i < 2; i++) {
        const bar = coveringBar(el);
        if (!bar) return;
        window.scrollBy({ top: clearanceFor(el.getBoundingClientRect(), bar.getBoundingClientRect(), innerHeight), behavior: "instant" });
      }
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  return null;
}
