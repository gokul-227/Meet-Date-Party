"use client";
// Short first-steps guidance on Home for a new member. It can be dismissed (remembered in this browser) and links
// to "Explore everything" for the full list. Steps come from src/lib/feature-map.ts.
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { FIRST_STEPS } from "@/lib/feature-map";

export const FIRST_STEPS_KEY = "mdp_first_steps_hidden";
const CHANGE = "mdp-first-steps";
// Also kept in memory, for browsers that refuse storage (private mode): hidden for this visit at least.
let hiddenNow = false;

export function firstStepsHidden() {
  try {
    return hiddenNow || localStorage.getItem(FIRST_STEPS_KEY) === "1";
  } catch {
    return hiddenNow;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener(CHANGE, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(CHANGE, fn);
    window.removeEventListener("storage", fn);
  };
}

export function FirstSteps() {
  // The server render counts as hidden, so a dismissed card never flashes on load.
  const hidden = useSyncExternalStore(subscribe, firstStepsHidden, () => true);
  if (hidden) return null;
  return <FirstStepsCard onHide={hideFirstSteps} />;
}

/** Remembers the choice and moves focus to the page so keyboard users are not left on a removed button. */
export function hideFirstSteps() {
  hiddenNow = true;
  try {
    localStorage.setItem(FIRST_STEPS_KEY, "1");
  } catch {
    // Private mode: the in-memory flag hides it for this visit.
  }
  window.dispatchEvent(new Event(CHANGE));
  document.getElementById("main-content")?.focus();
}

export function FirstStepsCard({ onHide }: { onHide: () => void }) {
  return (
    <section className="ui-card ui-card--pad fst" aria-labelledby="fst-h">
      <div className="fst__head">
        <div>
          <h2 id="fst-h">New here? Start with these</h2>
          <p>Five quick steps to make plans. You can come back to any of them later.</p>
        </div>
        <button type="button" className="fst__close" aria-label="Hide first steps" onClick={onHide}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <ol className="fst__list">
        {FIRST_STEPS.map((s) => (
          <li key={s.id}>
            <Link className="fst__step" href={s.href}>
              <strong>{s.label}</strong>
              <span>{s.what}</span>
            </Link>
          </li>
        ))}
      </ol>
      <Link className="fst__all" href="/everything">
        See everything you can do
      </Link>
    </section>
  );
}
