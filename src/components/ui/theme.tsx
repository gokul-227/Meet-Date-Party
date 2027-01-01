"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeChoice = "system" | "light" | "dark";
import { THEME_KEY as KEY } from "./theme-script";

function apply(t: ThemeChoice) {
  const el = document.documentElement;
  if (t === "system") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", t);
  try {
    // "system" is stored too: without a stored choice the night look is the default (theme-script.ts).
    localStorage.setItem(KEY, t);
  } catch {
    /* storage blocked: theme still applies for this page view */
  }
  // Keep every toggle on the page (account menu, drawer, /settings) in step.
  window.dispatchEvent(new CustomEvent<ThemeChoice>(EVENT, { detail: t }));
}
const EVENT = "mdp-theme-change";

/** Current theme choice and a setter that persists it. */
export function useTheme(): [ThemeChoice, (t: ThemeChoice) => void] {
  const [theme, setTheme] = useState<ThemeChoice>("system");
  useEffect(() => {
    const a = document.documentElement.getAttribute("data-theme");
    // Sync with the attribute the head script set before hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(a === "light" || a === "dark" ? a : "system");
    const onChange = (e: Event) => setTheme((e as CustomEvent<ThemeChoice>).detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  return [
    theme,
    (t) => {
      apply(t);
      setTheme(t);
    },
  ];
}

/** Segmented System / Light / Dark control (used in the account menu). */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const opts: [ThemeChoice, string, typeof Sun][] = [
    ["system", "System", Monitor],
    ["light", "Light", Sun],
    ["dark", "Dark", Moon],
  ];
  return (
    <div className="ui-theme" role="radiogroup" aria-label="Colour theme">
      {opts.map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          className="ui-theme__opt"
          onClick={() => setTheme(v)}
        >
          <Icon size={16} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
