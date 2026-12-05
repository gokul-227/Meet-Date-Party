"use client";
// Soft sign-up prompts for signed-out visitors. Never block content:
//  - a join bar (sticky above the tab bar on phones, a slim banner under the top bar on desktop), dismissible 24 h;
//  - after 3 page views in a session, a small slide-in card (bottom right / above the bar), dismissible 24 h.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { BAR_DISMISS_KEY, SLIDE_AFTER_VIEWS, SLIDE_DISMISS_KEY, countView, dismiss, dismissedRecently } from "@/lib/auth-gate/intent";
import { trackGate } from "@/lib/auth-gate/track";

const HIDDEN_ON = /^\/(login|register|verify-email|complete-profile|welcome)(\/|$)/;
const local = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const session = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export function SignupPrompts({ onSignup }: { onSignup: () => void }) {
  const pathname = usePathname() ?? "/";
  const [bar, setBar] = useState(false);
  const [slide, setSlide] = useState(false);

  useEffect(() => {
    if (HIDDEN_ON.test(pathname)) return;
    const views = countView(pathname, session());
    const showBar = !dismissedRecently(BAR_DISMISS_KEY, local());
    const showSlide = views >= SLIDE_AFTER_VIEWS && !dismissedRecently(SLIDE_DISMISS_KEY, local()) && session()?.getItem("mdp-join-slide-seen") !== "1";
    // Client-only prompts (storage decides), so they mount after hydration and never change the server HTML.
    const t = setTimeout(() => {
      if (showBar) {
        setBar((was) => {
          if (!was) trackGate("prompt_shown", "prompt", { method: "bar" });
          return true;
        });
      }
      if (showSlide) {
        session()?.setItem("mdp-join-slide-seen", "1");
        setSlide(true);
        trackGate("prompt_shown", "prompt", { method: "slide" });
      }
    }, 600);
    return () => clearTimeout(t);
  }, [pathname]);

  if (HIDDEN_ON.test(pathname)) return null;
  const join = (method: "bar" | "slide") => {
    trackGate("prompt_clicked", "prompt", { method });
    onSignup();
  };
  return (
    <>
      {bar && (
        <aside className="gate-bar" aria-label="Join Meet-Date-Party">
          <span className="gate-bar__text">
            <Sparkles size={16} aria-hidden="true" />
            <span>
              <strong>Join Meet-Date-Party: free.</strong>
              <span className="gate-bar__more"> RSVP, save events, follow venues and go out together.</span>
            </span>
          </span>
          <span className="gate-bar__actions">
            <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => join("bar")} aria-haspopup="dialog">
              Sign up
            </button>
            <button
              type="button"
              className="gate-x"
              aria-label="Dismiss for 24 hours"
              onClick={() => {
                dismiss(BAR_DISMISS_KEY, local());
                setBar(false);
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </span>
        </aside>
      )}
      {slide && (
        <aside className={"gate-slide" + (bar ? " gate-slide--above-bar" : "")} aria-labelledby="gate-slide-h">
          <button
            type="button"
            className="gate-x gate-slide__x"
            aria-label="Dismiss sign-up suggestion"
            onClick={() => {
              dismiss(SLIDE_DISMISS_KEY, local());
              setSlide(false);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
          <h2 id="gate-slide-h">Enjoying the tour?</h2>
          <p>Create a free account to RSVP, save places, join communities and see who&apos;s going.</p>
          <button type="button" className="ui-btn ui-btn--primary ui-btn--block" onClick={() => join("slide")} aria-haspopup="dialog">
            Sign up free
          </button>
        </aside>
      )}
    </>
  );
}
