"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/client";
import "./account.css";
import "./account-deletion.css";
import { BrandLogo } from "@/components/ui/brand-logo";
import { RESTORE_EMAIL_KEY } from "./account-deletion";

const longDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

export function RestoreAccount() {
  const scheduled = longDate(useSearchParams().get("scheduled") ?? "");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  // Right after deleting, the address is known on this device (Settings keeps it for this tab only).
  useEffect(() => {
    const known = sessionStorage.getItem(RESTORE_EMAIL_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
    if (known) setEmail((e) => e || known);
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="acc-restore" id="main-content">
      <Link href="/" className="acc-restore__brand">
        <BrandLogo size={32} /> Meet-Date-Party
      </Link>
      <Card className="acc-restore__card">
        <ol className="acc-restore__steps" aria-label="Steps">
          <li aria-current={step === "email" ? "step" : undefined}>1. Email</li>
          <li aria-current={step === "code" ? "step" : undefined}>2. Code</li>
        </ol>
        <h1>{scheduled ? "Your account is scheduled for deletion" : "Restore your account"}</h1>
        <p className="acc-hint">
          {scheduled ? `It will be permanently deleted on ${scheduled}. ` : ""}
          While deletion is pending your account is hidden and normal sign-in is blocked. To cancel the deletion and
          restore your account, sign in here with a one-time code sent to your email. Dating discovery stays paused until you turn it on again in Dating settings.
        </p>
        {error && (
          <p role="alert" className="acc-error">
            {error}
          </p>
        )}
        {step === "email" ? (
          <form
            className="acc-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api("auth/code/request", { email: email.trim() });
                setStep("code");
                setWait(60);
              });
            }}
          >
            <Input label="Email address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <Button variant="primary" type="submit" loading={busy}>
              Send code
            </Button>
          </form>
        ) : (
          <form
            className="acc-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api("account/delete/cancel", { email: email.trim(), code: code.trim() });
                sessionStorage.removeItem(RESTORE_EMAIL_KEY);
                location.assign("/settings");
              });
            }}
          >
            <Input label="6-digit code" inputMode="numeric" required maxLength={6} pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="one-time-code" />
            <p className="acc-hint">
              We sent a 6-digit code to {email.trim()}. It expires in 10 minutes. Don&apos;t see it? Check your spam or
              junk folder (sent by contact@meet-date-party.com).
            </p>
            <Button variant="primary" type="submit" loading={busy}>
              Cancel deletion and sign in
            </Button>
          </form>
        )}
        <div className="acc-restore__links">
          {step === "code" ? (
            <>
              <button type="button" onClick={() => (setStep("email"), setCode(""), setError(""))}>
                Use a different email
              </button>
              <button
                type="button"
                disabled={wait > 0 || busy}
                aria-live="polite"
                onClick={() =>
                  void run(async () => {
                    await api("auth/code/request", { email: email.trim() });
                    setWait(60);
                  })
                }
              >
                {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
              </button>
            </>
          ) : (
            <Link href="/login">Back to sign in</Link>
          )}
        </div>
      </Card>
    </main>
  );
}
