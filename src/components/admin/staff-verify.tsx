"use client";
// Staff console step-up (F054): after signing in, staff confirm a fresh code from their email before the console
// opens. The confirmation lasts 12 hours for this session.

import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";

export function StaffVerify({ hours }: { hours: number }) {
  const [code, setCode] = useState("");
  const [sent, setSent] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<"" | "send" | "verify">("");

  async function send() {
    setBusy("send");
    setErr("");
    try {
      await api("console/users/step-up", {});
      setSent("We emailed you a 6-digit code. It expires in 10 minutes.");
    } catch (e) {
      setErr((e as Error).message || "We could not send a code. Try again in a moment.");
    } finally {
      setBusy("");
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from your email.");
    setBusy("verify");
    setErr("");
    try {
      await api("console/session/verify", { code });
      window.location.reload();
    } catch (e) {
      setErr((e as Error).message || "That code did not work. Check it or send a new one.");
      setBusy("");
    }
  }

  return (
    <main className="adm-login" id="main-content">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <span className="adm-brand__mark" aria-hidden="true">
            MDP
          </span>
          <div>
            <h1>Confirm it’s you</h1>
            <p className="mdp-muted">
              To open the staff console, enter a code from your email. You stay confirmed for {hours} hours on this device.
            </p>
          </div>
        </div>
        <form onSubmit={verify} noValidate>
          <Button type="button" onClick={send} loading={busy === "send"} disabled={!!busy}>
            {sent ? "Send a new code" : "Email me a code"}
          </Button>
          {sent && (
            <p className="mdp-muted" role="status">
              {sent}
            </p>
          )}
          <label className="adm-field">
            6-digit code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              aria-invalid={!!err || undefined}
              aria-describedby={err ? "staff-verify-error" : undefined}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          {err && (
            <p className="mdp-error" role="alert" id="staff-verify-error">
              {err}
            </p>
          )}
          <Button type="submit" variant="primary" loading={busy === "verify"} disabled={!!busy || code.length !== 6}>
            Open the staff console
          </Button>
        </form>
      </div>
    </main>
  );
}
