"use client";
// Soft sign-up prompts for signed-out visitors. Never block content:
//  - a join bar (sticky above the tab bar on phones, a slim banner under the top bar on desktop), dismissible 24 h;
//  (The "Enjoying the tour?" slide-in card was removed by owner decision; action-triggered prompts stay.)
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { BAR_DISMISS_KEY, dismiss, dismissedRecently } from "@/lib/auth-gate/intent";
import { trackGate } from "@/lib/auth-gate/track";

const HIDDEN_ON = /^\/(login|register|verify-email|complete-profile|welcome)(\/|$)/;
const local = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function SignupPrompts({ onSignup }: { onSignup: () => void }) {
  const pathname = usePathname() ?? "/";
  const [bar, setBar] = useState(false);

  useEffect(() => {
    if (HIDDEN_ON.test(pathname)) return;
    const showBar = !dismissedRecently(BAR_DISMISS_KEY, local());
    // Client-only prompts (storage decides), so they mount after hydration and never change the server HTML.
    const t = setTimeout(() => {
      if (showBar) {
        setBar((was) => {
          if (!was) trackGate("prompt_shown", "prompt", { method: "bar" });
          return true;
        });
      }
    }, 600);
    return () => clearTimeout(t);
  }, [pathname]);

  if (HIDDEN_ON.test(pathname)) return null;
  const join = (method: "bar") => {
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
              Join free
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
    </>
  );
}
