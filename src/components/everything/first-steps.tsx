"use client";
// Short first-steps guidance on Home for a new member. It can be dismissed (remembered in this browser) and links
// to "Explore everything" for the full list. Steps come from src/lib/feature-map.ts.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, X } from "lucide-react";
import { api } from "@/lib/client";
import { FIRST_STEPS, type FirstStepId } from "@/lib/feature-map";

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
  const [done, setDone] = useState<Partial<Record<FirstStepId, boolean>>>({});
  useEffect(() => {
    if (hidden) return;
    let live = true;
    // Ticks are a bonus: when the read fails the card still works as plain links.
    api<Record<FirstStepId, boolean>>("profile/me/first-steps").then((r) => live && setDone(r)).catch(() => {});
    return () => {
      live = false;
    };
  }, [hidden]);
  if (hidden) return null;
  return <FirstStepsCard onHide={hideFirstSteps} done={done} />;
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

const TONE: Record<FirstStepId, string> = { city: "blue", event: "pink", group: "violet", together: "orange", profile: "green" };

export function FirstStepsCard({ onHide, done = {} }: { onHide: () => void; done?: Partial<Record<FirstStepId, boolean>> }) {
  const count = FIRST_STEPS.filter((s) => done[s.id as FirstStepId]).length;
  const all = count === FIRST_STEPS.length;
  return (
    <section className="ui-card ui-card--pad fst" aria-labelledby="fst-h">
      <div className="fst__head">
        <div>
          <h2 id="fst-h">{all ? "You're all set" : "New here? Start with these"}</h2>
          <p>{all ? "All five done. Hide this card when you like." : `${count} of ${FIRST_STEPS.length} done`}</p>
        </div>
        <button type="button" className="fst__close" aria-label="Hide first steps" onClick={onHide}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="fst__bar" role="progressbar" aria-label="First steps done" aria-valuemin={0} aria-valuemax={FIRST_STEPS.length} aria-valuenow={count}>
        <span style={{ transform: `scaleX(${count / FIRST_STEPS.length})` }} />
      </div>
      <ol className="fst__list">
        {FIRST_STEPS.map((s) => {
          const ok = !!done[s.id as FirstStepId];
          return (
            <li key={s.id}>
              <Link className={`fst__step cat-${TONE[s.id as FirstStepId]}${ok ? " is-done" : ""}`} href={s.href}>
                <strong>
                  {ok && <Check size={16} aria-hidden="true" className="fst__tick" />}
                  {s.label}
                  {ok && <span className="sr-only"> (done)</span>}
                </strong>
                <span>{s.what}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Link className="fst__all" href="/everything">
        See everything you can do
      </Link>
    </section>
  );
}
