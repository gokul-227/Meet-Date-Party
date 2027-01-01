"use client";
// Passwordless "Log in or sign up": Google/Microsoft, or a one-time 6-digit email code.
// Used by /login, /register and the landing page card.
import { track } from "@/lib/analytics/client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
import { captureRef, carryRef } from "@/lib/invites";
import { SuspendedNotice, type SuspensionNotice } from "./suspended-notice";
import "./account.css";

export function ProviderIcon({ id }: { id: string }) {
  if (id === "google")
    return (
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
    );
  if (id === "microsoft")
    return (
      <svg width="18" height="18" viewBox="0 0 23 23" aria-hidden="true">
        <path fill="#f35325" d="M1 1h10v10H1z" />
        <path fill="#81bc06" d="M12 1h10v10H12z" />
        <path fill="#05a6f0" d="M1 12h10v10H1z" />
        <path fill="#ffba08" d="M12 12h10v10H12z" />
      </svg>
    );
  return null;
}

type RequestResult = { resendIn: number; expiresIn: number; alreadySent?: boolean; message?: string };
type VerifyResult = { next: string | null };

const SIMPLE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function CodeSignIn({
  next: nextPath,
  oauthProviders = [],
  initialError = "",
  onVerified,
  onCodeRequested,
  onStep,
  emailRef,
  showLegal = true,
  dividerLabel = "or use an email code",
}: {
  next: string;
  oauthProviders?: { id: string; label: string }[];
  initialError?: string;
  /** Replaces the default client-side navigation after a correct code (the sign-up gate does a full reload). */
  onVerified?: (target: string) => void;
  /** Called once a code was sent (gate funnel: sign-up started). */
  onCodeRequested?: () => void;
  /** Told when the form moves between asking for the email and asking for the code (the sign-in path). */
  onStep?: (step: "email" | "code") => void;
  emailRef?: React.Ref<HTMLInputElement>;
  /** Shows the concise terms/privacy/18+ line under the email form. */
  showLegal?: boolean;
  dividerLabel?: string;
}) {
  const router = useRouter();
  // An invite code from the link this visit started with travels in `next` (see lib/invites.ts).
  const [next, setNext] = useState(nextPath);
  useEffect(() => {
    captureRef();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the code is only known in the browser
    setNext(carryRef(nextPath));
  }, [nextPath]);
  const [step, setStep] = useState<"email" | "code">("email");
  useEffect(() => onStep?.(step), [step, onStep]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [suspension, setSuspension] = useState<SuspensionNotice | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const instructionsId = useId();
  const shownError = error || (step === "email" ? initialError : "");
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (step === "code" && !busy) codeRef.current?.focus();
  }, [step, busy]);

  useEffect(() => {
    if (step !== "code" || wait === 0) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step, wait]);

  async function sendCode(rawAddress: string, isResend = false) {
    const address = rawAddress.trim().toLowerCase();
    if (!SIMPLE_EMAIL.test(address)) {
      setError("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    setError("");
    setStatusMsg("");
    try {
      const r = await api<RequestResult>("auth/code/request", { email: address });
      track("signup_started", { method: "email_code" });
      setEmail(address);
      setResendAt(Date.now() + r.resendIn * 1000);
      setNow(Date.now());
      setStep("code");
      if (r.alreadySent) {
        setStatusMsg(
          r.message ||
            `We already sent a code to ${address}. Check your inbox and spam folder, or wait ${r.resendIn}s to send another.`,
        );
      } else if (isResend) {
        setStatusMsg("We sent a new 6-digit code. Check your inbox and spam folder.");
      }
      onCodeRequested?.();
      setCode("");
    } catch (e) {
      setError((e as Error).message || "We couldn't send your code right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (busy) return;
    if (!/^\d{6}$/.test(value)) {
      setError("Enter all 6 digits from your email.");
      return;
    }
    setBusy(true);
    setError("");
    setStatusMsg("");
    try {
      const r = await api<VerifyResult>("auth/code/verify", { email: email.trim().toLowerCase(), code: value });
      const target = r.next ? `${r.next}?next=${encodeURIComponent(next)}` : next;
      if (onVerified) return onVerified(target);
      router.push(target);
      router.refresh();
    } catch (e) {
      const notice = (e as { data?: { suspension?: SuspensionNotice } }).data?.suspension;
      if (notice) return setSuspension(notice);
      setError((e as Error).message || "That code didn't work. Please check it or request a new one.");
      setCode("");
      setBusy(false);
    }
  }

  if (suspension) return <SuspendedNotice notice={suspension} />;
  return (
    <div className="acc-code">
      {shownError && (
        <p id={errorId} role="alert" className="acc-error">
          {shownError}
          {/suspended|deletion/i.test(shownError) && (
            <>
              {" "}
              <Link href="/account/restore">Restore an account scheduled for deletion</Link>
            </>
          )}
        </p>
      )}
      {statusMsg && (
        <p role="status" aria-live="polite" className="acc-status-msg">
          {statusMsg}
        </p>
      )}
      {step === "email" ? (
        <>
          {oauthProviders.length > 0 && (
            <>
              <div className="acc-oauth">
                {oauthProviders.map((p) => (
                  <form key={p.id} method="post" action={`/api/auth/oauth/${p.id}/start?next=${encodeURIComponent(next)}`}><button type="submit"
                    className="ui-btn ui-btn--secondary ui-btn--lg ui-btn--block acc-oauth__btn"
                  >
                    <ProviderIcon id={p.id} />
                    Continue with {p.label}
                  </button></form>
                ))}
              </div>
              <p className="acc-divider" role="separator">
                {dividerLabel}
              </p>
            </>
          )}
          <form
            className="acc-form"
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode(email);
            }}
          >
            <label className="acc-field">
              <span>Email address</span>
              <input
                required
                ref={emailRef}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <Button type="submit" variant="primary" size="lg" block disabled={busy} icon={<Mail size={18} />}>
              {busy ? "Sending code…" : "Email me a sign-in code"}
            </Button>
            {showLegal && (
              <p className="acc-legal-note">
                By continuing you agree to our <Link href="/terms">Terms</Link> and{" "}
                <Link href="/privacy">Privacy Policy</Link>. Must be 18+ for dating.
              </p>
            )}
          </form>
        </>
      ) : (
        <form
          className="acc-form"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
        >
          <p id={instructionsId} className="acc-code__sent">
            Enter the 6-digit code we sent to <strong>{email}</strong>. It expires in 10 minutes.
          </p>
          <p className="acc-code__spam">
            Don&apos;t see it? Check your spam or junk folder (sent by <span>contact@meet-date-party.com</span>).
          </p>
          <label className="acc-field">
            <span className="sr-only">6-digit code</span>
            <span className="acc-otp">
              <input
                ref={codeRef}
                name="code"
                className="acc-otp__input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                aria-label="6-digit code"
                aria-describedby={shownError ? `${instructionsId} ${errorId}` : instructionsId}
                aria-invalid={Boolean(shownError)}
                value={code}
                disabled={busy}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setError("");
                  setCode(v);
                  if (v.length === 6) void verify(v);
                }}
                onPaste={(e) => {
                  const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                  if (!v) return;
                  e.preventDefault();
                  setError("");
                  setCode(v);
                  if (v.length === 6) void verify(v);
                }}
              />
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={
                    "acc-otp__box" + (i === Math.min(code.length, 5) && !busy ? " acc-otp__box--active" : "")
                  }
                >
                  {code[i] ?? ""}
                </span>
              ))}
            </span>
          </label>
          <Button type="submit" variant="primary" size="lg" block disabled={busy || code.length !== 6}>
            {busy ? "Checking…" : "Continue"}
          </Button>
          <div className="acc-code__actions">
            <button
              type="button"
              className="acc-link"
              disabled={busy}
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
                setStatusMsg("");
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Use a different email
            </button>
            <button
              type="button"
              className="acc-link"
              disabled={wait > 0 || busy}
              onClick={() => void sendCode(email, true)}
              aria-live="polite"
            >
              {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
