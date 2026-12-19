"use client";
// The sign-up modal: contextual headline, Google / Microsoft / email code, "Already have an account? Log in",
// legal note. Native <dialog> (inert background) plus an explicit Tab trap, Escape and backdrop close.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Heart, X } from "lucide-react";
import { CodeSignIn, ProviderIcon } from "@/components/account/code-sign-in";
import { gateTitle, type GateRequest } from "@/lib/auth-gate/intent";
import { trackGate } from "@/lib/auth-gate/track";

const PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "microsoft", label: "Microsoft" },
] as const;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function SignupModal({
  req,
  returnTo,
  onClose,
}: {
  req: GateRequest;
  returnTo: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const opener = useRef<Element | null>(null);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const title = mode === "login" ? "Welcome back" : gateTitle(req);

  useLayoutEffect(() => {
    const d = ref.current;
    opener.current = document.activeElement;
    if (d && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    }
    const first =
      d?.querySelector<HTMLElement>(".gate-oauth a") ??
      d?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    document.body.classList.add("mdp-noscroll");
    return () => {
      d?.close?.();
      document.body.classList.remove("mdp-noscroll");
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  const trap = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !ref.current) return;
    const items = [
      ...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    ].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0],
      last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const next = encodeURIComponent(returnTo);
  return (
    <dialog
      ref={ref}
      className="gate-modal"
      aria-labelledby="gate-title"
      aria-describedby="gate-sub"
      aria-modal="true"
      onKeyDown={trap}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="gate-card">
        <button
          type="button"
          className="gate-close"
          aria-label="Close sign-up dialog"
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
        <div className="gate-mark">
          <Heart aria-hidden size={20} fill="currentColor" /> Meet-Date-Party
        </div>
        <h2 id="gate-title">{title}</h2>
        <p id="gate-sub" className="gate-sub">
          {mode === "login"
            ? "Log in with the same option you used before. No password needed."
            : "Join for free without a password. You'll come right back here."}
        </p>
        <div className="gate-oauth">
          {PROVIDERS.map((p) => (
            <a
              key={p.id}
              className="ui-btn ui-btn--secondary ui-btn--lg ui-btn--block gate-provider"
              href={`/api/auth/oauth/${p.id}/start?next=${next}`}
              onClick={() => trackGate("started", req.action, { method: p.id })}
            >
              <ProviderIcon id={p.id} />
              Continue with {p.label}
            </a>
          ))}
        </div>
        <p className="acc-divider gate-divider" role="separator">
          or use an email code
        </p>
        <CodeSignIn
          next={returnTo}
          emailRef={emailRef}
          onCodeRequested={() =>
            trackGate("started", req.action, { method: "email" })
          }
          onVerified={(target) => window.location.assign(target)}
        />
        <p className="gate-switch">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="gate-link"
                onClick={() => {
                  setMode("login");
                  emailRef.current?.focus();
                }}
              >
                Log in
              </button>
            </>
          ) : (
            <>
              New here?{" "}
              <button
                type="button"
                className="gate-link"
                onClick={() => setMode("signup")}
              >
                Create a free account
              </button>
            </>
          )}
        </p>
        <p className="gate-legal">
          By continuing you agree to our <Link href="/terms">Terms</Link> and
          confirm you have read our <Link href="/privacy">Privacy Policy</Link>.
          You must be 18 or older.
        </p>
      </div>
    </dialog>
  );
}
