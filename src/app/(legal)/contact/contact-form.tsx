"use client";
// Contact form -> POST /api/contact -> SupportTicket (admin console › Support).
import { useState } from "react";

export function ContactForm() {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("busy");
    setErr("");
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const v = await r.json().catch(() => ({}));
      if (r.status === 429) throw new Error("You have sent several messages in the last hour. Your text is kept here: try again later, or email contact@meet-date-party.com.");
      if (!r.ok) throw new Error(v.error || "Could not send your message. Your text is kept here: try again, or email contact@meet-date-party.com.");
      setState("sent");
    } catch (x) {
      setErr((x as Error).message);
      setState("idle");
    }
  }
  if (state === "sent") return <p role="status" className="contact-sent">Thanks, your message reached our support inbox. We reply by email.</p>;
  return (
    <form className="contact-form" onSubmit={submit}>
      <label>Name<input name="name" maxLength={100} autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      <label>Subject<input name="subject" required minLength={3} maxLength={150} /></label>
      <label>Message<textarea name="message" required minLength={10} maxLength={5000} rows={6} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="contact-hp" />
      {err && <p role="alert" className="contact-error">{err}</p>}
      <button type="submit" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
