"use client";
// Short first-steps guidance on Home for a new member. It can be dismissed (remembered in this browser) and links
// to "Explore everything" for the full list. Steps come from src/lib/feature-map.ts.
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { FIRST_STEPS } from "@/lib/feature-map";

export const FIRST_STEPS_KEY = "mdp_first_steps_hidden";

export function FirstSteps() {
  // Hidden until the browser says otherwise, so a dismissed card never flashes on load.
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(FIRST_STEPS_KEY) === "1");
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(FIRST_STEPS_KEY, "1");
    } catch {
      // Private mode: hidden for this visit only.
    }
    document.getElementById("main-content")?.focus();
  };
  return (
    <section className="ui-card ui-card--pad fst" aria-labelledby="fst-h">
      <div className="fst__head">
        <div>
          <h2 id="fst-h">New here? Start with these</h2>
          <p>Five quick steps to make plans. You can come back to any of them later.</p>
        </div>
        <button type="button" className="fst__close" aria-label="Hide first steps" onClick={hide}>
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
