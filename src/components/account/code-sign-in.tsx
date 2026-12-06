"use client";
// Passwordless "Log in or sign up": Google/Microsoft, or a one-time 6-digit email code.
// Used by /login, /register and the landing page card.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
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

type RequestResult = { resendIn: number; expiresIn: number };
type VerifyResult = { next: string | null };

export function CodeSignIn({
  next,
  oauthProviders = [],
  initialError = "",
  onVerified,
  onCodeRequested,
  emailRef,
}: {
  next: string;
  oauthProviders?: { id: string; label: string }[];
  initialError?: string;
  /** Replaces the default client-side navigation after a correct code (the sign-up gate does a full reload). */
  onVerified?: (target: string) => void;
  /** Called once a code was sent (gate funnel: sign-up started). */
  onCodeRequested?: () => void;
  emailRef?: React.Ref<HTMLInputElement>;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);
  const shownError = error || initialError;
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (step !== "code" || wait === 0) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step, wait]);

  async function sendCode(address: string) {
    setBusy(true);
    setError("");
    try {
      const r = await api<RequestResult>("auth/code/request", { email: address });
      setResendAt(Date.now() + r.resendIn * 1000);
      setNow(Date.now());
      setStep("code");
      onCodeRequested?.();
      setCode("");
      setTimeout(() => codeRef.current?.focus(), 0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (busy || !/^\d{6}$/.test(value)) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<VerifyResult>("auth/code/verify", { email, code: value });
      const target = r.next ? `${r.next}?next=${encodeURIComponent(next)}` : next;
      if (onVerified) return onVerified(target);
      router.push(target);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setCode("");
      setBusy(false);
      setTimeout(() => codeRef.current?.focus(), 0);
    }
  }

  return (
    <div className="acc-code">
      {shownError && (
        <p role="alert" className="acc-error">
          {shownError}
          {/suspended|deletion/i.test(shownError) && (
            <>
              {" "}
              <Link href="/account/restore">Restore an account scheduled for deletion</Link>
            </>
          )}
        </p>
      )}
      {step === "email" ? (
        <>
          {oauthProviders.length > 0 && (
            <>
              <div className="acc-oauth">
                {oauthProviders.map((p) => (
                  <a
                    key={p.id}
                    className="ui-btn ui-btn--secondary ui-btn--lg ui-btn--block"
                    href={`/api/auth/oauth/${p.id}/start?next=${encodeURIComponent(next)}`}
                  >
                    <ProviderIcon id={p.id} />
                    Continue with {p.label}
                  </a>
                ))}
              </div>
              <p className="acc-divider" role="separator">
                or use an email code
              </p>
            </>
          )}
          <form
            className="acc-form"
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode(email.trim());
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
              {busy ? "Sending code…" : "Continue with email"}
            </Button>
            <p className="acc-hint acc-code__note">
              We&apos;ll email you a 6-digit code. New here? The same code creates your account.
            </p>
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
          <p className="acc-code__sent">
            Enter the 6-digit code we sent to <strong>{email}</strong>. It expires in 10 minutes.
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
                value={code}
                disabled={busy}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                  if (v.length === 6) void verify(v);
                }}
                onPaste={(e) => {
                  const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                  if (!v) return;
                  e.preventDefault();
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
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Use a different email
            </button>
            <button
              type="button"
              className="acc-link"
              disabled={wait > 0 || busy}
              onClick={() => void sendCode(email)}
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
