"use client";
// What a suspended member sees after entering a correct sign-in code: the reason, and one appeal.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";

export type SuspensionNotice = { reason: string; appeal: "none" | "waiting" | "upheld"; note: string; token: string | null };

export function SuspendedNotice({ notice }: { notice: SuspensionNotice }) {
  const [sent, setSent] = useState(notice.appeal === "waiting");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className="acc-code" aria-labelledby="suspended-title">
      <h2 id="suspended-title" ref={title} tabIndex={-1}>Your account is suspended</h2>
      <p>
        <b>Reason:</b> {notice.reason || "No reason was written down for you. You can ask for a review below."}
      </p>
      <p className="acc-hint">
        You cannot sign in while it is suspended. See our <Link href="/community-guidelines">community guidelines</Link>.
      </p>
      {notice.appeal === "upheld" ? (
        <p role="status">
          We looked at your appeal and kept the suspension.{notice.note && ` Our answer: ${notice.note}`} If you have new
          information, <Link href="/contact">contact us</Link>.
        </p>
      ) : sent ? (
        <p role="status">We have your appeal. A person will look at it. Sign in here again to see the answer.</p>
      ) : (
        <form
          className="acc-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const message = String(new FormData(e.currentTarget).get("message")).trim();
            setBusy(true);
            setError("");
            try {
              await api("auth/suspension/appeal", { token: notice.token, message });
              setSent(true);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="acc-field">
            Why should we change this?
            <textarea name="message" required minLength={10} maxLength={2000} rows={4} />
          </label>
          {error && <p role="alert" className="acc-error">{error}</p>}
          <Button variant="primary" type="submit" loading={busy}>
            Send appeal
          </Button>
        </form>
      )}
    </section>
  );
}
