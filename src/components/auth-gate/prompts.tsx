"use client";
// Soft sign-up prompts for signed-out visitors. Never block content:
//  - a join bar (a slim banner under the top bar on desktop; left out on phones, where the top bar shows Join free),
//    dismissible 24 h;
//  (The "Enjoying the tour?" slide-in card was removed by owner decision; action-triggered prompts stay.)
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, UserPlus, X } from "lucide-react";
import { BAR_DISMISS_KEY, dismiss, dismissedRecently } from "@/lib/auth-gate/intent";
import { trackGate } from "@/lib/auth-gate/track";
import { api } from "@/lib/client";
import { captureRef, forgetRef } from "@/lib/invites";

const HIDDEN_ON = /^\/(login|register|verify-email|complete-profile|welcome|join)(\/|$)/;
const local = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function SignupPrompts({ onSignup }: { onSignup: () => void }) {
  const pathname = usePathname() ?? "/";
  const [bar, setBar] = useState(true);
  const counted = useRef(false);
  const barRef = useRef<HTMLElement>(null);
  const [inviter, setInviter] = useState<string | null>(null);

  // Arrived through a member's link (?ref=): say who invited them and what that member will see.
  useEffect(() => {
    if (HIDDEN_ON.test(pathname)) return;
    const code = captureRef();
    if (!code) return;
    let live = true;
    api<{ name: string }>(`invites/by/${code}`)
      .then((r) => live && setInviter(r.name))
      .catch(() => live && forgetRef());
    return () => {
      live = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (HIDDEN_ON.test(pathname)) return;
    // The bar is part of the server HTML, so the page does not jump when it appears. A bar dismissed in the last
    // 24 hours is hidden before first paint by THEME_SCRIPT (html[data-join-bar="off"]) and removed here.
    const showBar = !dismissedRecently(BAR_DISMISS_KEY, local());
    const t = setTimeout(() => {
      if (!showBar) setBar(false);
      // Counted only where it is on screen (phones leave it out, see .gate-bar in public-pages.css).
      else if (!counted.current && barRef.current?.getClientRects().length) {
        counted.current = true;
        trackGate("prompt_shown", "prompt", { method: "bar" });
      }
    }, 600);
    return () => clearTimeout(t);
  }, [pathname]);

  if (HIDDEN_ON.test(pathname)) return null;
  const join = (method: "bar") => {
    trackGate("prompt_clicked", "prompt", { method });
    onSignup();
  };
  if (inviter)
    return (
      <aside className="gate-bar gate-bar--invite" aria-label="Your invite">
        <span className="gate-bar__text">
          <UserPlus size={18} aria-hidden="true" />
          <span>
            <strong>{inviter} invited you.</strong>
            <span> If you join, {inviter} sees your name.</span>
          </span>
        </span>
        <span className="gate-bar__actions">
          <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => join("bar")} aria-haspopup="dialog">
            Join free
          </button>
          <button
            type="button"
            className="gate-x"
            aria-label="Continue without the invite"
            title="Continue without the invite"
            onClick={() => {
              forgetRef();
              setInviter(null);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </span>
      </aside>
    );
  return (
    <>
      {bar && (
        <aside className="gate-bar" aria-label="Join free" ref={barRef}>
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
