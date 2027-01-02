"use client";
// The guest's answer to a shared outing link. Signing up is asked for only here, when the guest sends an answer:
// the request (with the optional message) is kept by the sign-up gate and, back on this page signed in, sent after
// one explicit tap (lib/auth-gate/intent.ts: outings/<id>/request is replayable with a confirm bar).
import { useState } from "react";
import { useRequireAuth } from "@/components/auth-gate";

export function AskToJoin({ id, title, host }: { id: string; title: string; host: string | null }) {
  const gate = useRequireAuth();
  const [message, setMessage] = useState("");
  return (
    <form
      className="join-answer"
      onSubmit={(e) => {
        e.preventDefault();
        gate({
          action: "go-together",
          title: `Sign up to send your answer to ${host ?? "the host"}`,
          target: title,
          payload: { kind: "api", path: `outings/${id}/request`, body: { message: message.trim().slice(0, 500) } },
        });
      }}
    >
      <label htmlFor="join-answer-msg">Your answer to {host ?? "the host"} (optional)</label>
      <textarea
        id="join-answer-msg"
        maxLength={500}
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Hi! I would like to come along."
      />
      <button type="submit" className="pk-btn pk-btn--white" aria-haspopup="dialog">
        Ask to join
      </button>
    </form>
  );
}
