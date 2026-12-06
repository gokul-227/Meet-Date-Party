"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/client";
import "./account.css";
import "./account-deletion.css";

const longDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
};

export function RestoreAccount() {
  const scheduled = longDate(useSearchParams().get("scheduled") ?? "");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    <main className="acc-restore">
      <Card className="acc-section">
        <h1>{scheduled ? "Your account is scheduled for deletion" : "Restore your account"}</h1>
        <p className="acc-hint">
          {scheduled ? `It will be permanently deleted on ${scheduled}. ` : ""}
          While deletion is pending your account is hidden and normal sign-in is blocked. To cancel the deletion and
          get everything back, sign in here with a one-time code sent to your email.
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
              });
            }}
          >
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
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
                location.assign("/settings");
              });
            }}
          >
            <Input label="6-digit code" inputMode="numeric" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" />
            <Button variant="primary" type="submit" loading={busy}>
              Cancel deletion and sign in
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
