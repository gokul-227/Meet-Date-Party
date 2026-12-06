"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Modal, Textarea } from "../ui";

/** Report a post: replaces the old window-style prompt. The server requires at least 10 characters. */
export function ReportPostDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const short = reason.trim().length < 10;
  const send = async () => {
    if (short) return setError("Please write at least 10 characters so moderators understand the problem.");
    setBusy(true);
    setError("");
    try {
      await onSubmit(reason.trim());
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Report this post"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={send}>
            Send report
          </Button>
        </>
      }
    >
      <Textarea
        label="What's wrong with this post?"
        hint="Only moderators see your report. The author is not told who reported it."
        name="reason"
        required
        rows={4}
        maxLength={1000}
        value={reason}
        error={error || undefined}
        onChange={(e) => setReason(e.target.value)}
      />
      <p className="ui-confirm__msg">
        <Link href="/safety#report">How reporting and blocking work</Link>
      </p>
    </Modal>
  );
}
