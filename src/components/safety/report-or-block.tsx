"use client";
// One place to report something (person, message, outing, community, event, story) and, when it is about a person,
// block them in the same step. Reports go to the moderation queue (POST /api/reports-v2); blocks apply across the
// social app and dating (POST /api/blocks).
import { useState } from "react";
import Link from "next/link";
import { Ban, Flag } from "lucide-react";
import { api } from "@/lib/client";
import { Button, FormCheckbox, Modal, Textarea, useToast } from "../ui";

export type ReportTargetType = "USER" | "MESSAGE" | "OUTING" | "COMMUNITY" | "EVENT" | "VENUE" | "STORY" | "POST" | "COMMENT" | "WEBPOST";

const NOUN: Record<ReportTargetType, string> = {
  USER: "this person",
  MESSAGE: "this message",
  OUTING: "this outing",
  COMMUNITY: "this community",
  EVENT: "this event",
  VENUE: "this place",
  STORY: "this story",
  POST: "this post",
  COMMENT: "this comment",
  WEBPOST: "this post from the web",
};

type Person = { username: string; name: string };

/** The submit button says exactly what will happen: report, block, or both. */
export function reportSubmitLabel(wantsReport: boolean, block: boolean): string {
  if (wantsReport && block) return "Report and block";
  if (block) return "Block";
  return "Send report";
}

export function ReportOrBlockDialog({
  targetType,
  targetId,
  person,
  onClose,
  onBlocked,
}: {
  targetType: ReportTargetType;
  targetId: string;
  /** The person behind the content; offers "Also block". */
  person?: Person | null;
  onClose: () => void;
  onBlocked?: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [block, setBlock] = useState(targetType === "USER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const wantsReport = reason.trim().length > 0;
  const willBlock = block && !!person;
  const send = async () => {
    if (!wantsReport && !block) return setError("Write what happened, or choose to block.");
    if (wantsReport && reason.trim().length < 10) return setError("Please write at least 10 characters so moderators understand the problem.");
    setBusy(true);
    setError("");
    try {
      if (wantsReport) await api("reports-v2", { targetType, targetId, reason: reason.trim() });
      if (block && person) await api("blocks", { username: person.username, action: "block" });
      const follow = wantsReport ? " You'll see the decision in Settings, under Your reports." : "";
      toast(block && person ? `Thanks. ${person.name} is blocked${wantsReport ? " and moderators will review your report" : ""}.${follow}` : `Thanks. Moderators will review your report.${follow}`);
      onClose();
      if (block && person) onBlocked?.();
    } catch (e) {
      setError((e as Error).message || "Something went wrong. Please try again.");
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={person && targetType === "USER" ? `Report or block ${person.name}` : `Report ${NOUN[targetType]}`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className={willBlock ? "ui-btn--danger" : undefined}
            loading={busy}
            onClick={send}
            icon={willBlock ? <Ban size={16} aria-hidden="true" /> : <Flag size={16} aria-hidden="true" />}
          >
            {reportSubmitLabel(wantsReport, willBlock)}
          </Button>
        </>
      }
    >
      <Textarea
        label={`What's wrong with ${NOUN[targetType]}?`}
        hint="Only moderators see your report. Nobody is told who reported them."
        name="reason"
        rows={4}
        maxLength={1000}
        value={reason}
        error={error || undefined}
        onChange={(e) => setReason(e.target.value)}
      />
      {person && (
        <FormCheckbox
          label={`Also block @${person.username}`}
          hint="You stop seeing each other in search, chats, outings, communities and dating."
          checked={block}
          onChange={(e) => setBlock(e.target.checked)}
        />
      )}
      <p className="ui-confirm__msg">
        <Link href="/safety#report">How reporting and blocking work</Link>
      </p>
    </Modal>
  );
}

/** Small "Report" button that opens the dialog. */
export function ReportButton({
  targetType,
  targetId,
  person,
  onBlocked,
  label,
  className,
}: {
  targetType: ReportTargetType;
  targetId: string;
  person?: Person | null;
  onBlocked?: () => void;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const text = label ?? (targetType === "USER" ? "Report or block" : "Report");
  return (
    <>
      <button type="button" className={className ?? "mdp-btn"} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Flag size={16} aria-hidden="true" /> {text}
      </button>
      {open && <ReportOrBlockDialog targetType={targetType} targetId={targetId} person={person} onClose={() => setOpen(false)} onBlocked={onBlocked} />}
    </>
  );
}
