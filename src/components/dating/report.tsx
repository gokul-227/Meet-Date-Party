"use client";
// Report and block from anywhere a person is shown: Discover, profile, matches and chat.
import { useState } from "react";
import { Ban, Flag } from "lucide-react";
import { Button, FormCheckbox, Modal, Select, Textarea, useConfirm, useToast } from "@/components/ui";
import { post } from "./api";
import { Note } from "./parts";
import { REPORT_CATEGORIES } from "./options";
import { reportSubmitLabel } from "@/components/safety/report-or-block";

export type Person = { id: string; name: string };

/** Asks first, then blocks. Resolves true when the person is blocked. */
export function useBlock() {
  const ask = useConfirm();
  const toast = useToast();
  return async (p: Person) => {
    if (
      !(await ask({
        title: `Block ${p.name}?`,
        message: "Your match and chat end now, and you will not see each other in dating or in the social app. We do not tell them.",
        confirmLabel: "Block",
        danger: true,
      }))
    )
      return false;
    try {
      await post("/users/" + p.id + "/block");
      toast(`${p.name} is blocked.`, "success");
      return true;
    } catch (e: any) {
      toast(e.message, "error");
      return false;
    }
  };
}

export function ReportForm({
  person,
  onDone,
  onBlocked,
  onCancel,
}: {
  person: Person;
  onDone: () => void;
  onBlocked?: () => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const [category, setCategory] = useState(""),
    [reason, setReason] = useState(""),
    [block, setBlock] = useState(false),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="dt-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          // A retry after the block step failed must not send the same report twice.
          if (!sent) {
            await post("/users/" + person.id + "/report", { reason, category });
            setSent(true);
          }
          if (block) await post("/users/" + person.id + "/block");
          toast(block ? `Report sent. ${person.name} is blocked.` : "Report sent to our safety team.", "success");
          if (block) onBlocked?.();
          onDone();
        } catch (e: any) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="dt-muted">
        Only our safety team sees this. We never tell {person.name} who reported them.
      </p>
      <Select label="What is wrong?" value={category} onChange={(e) => setCategory(e.target.value)} required>
        <option value="">Choose a reason</option>
        {REPORT_CATEGORIES.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Textarea
        label="What happened?"
        hint="Write at least 5 characters."
        value={reason}
        minLength={5}
        maxLength={1500}
        onChange={(e) => setReason(e.target.value)}
        required
      />
      <FormCheckbox
        label={`Also block ${person.name}`}
        hint="Ends your match and hides you from each other."
        checked={block}
        onChange={(e) => setBlock(e.target.checked)}
      />
      <Note tone="error">{error}</Note>
      <div className="dt-actions-end">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button
          type="submit"
          variant="primary"
          className={block ? "ui-btn--danger" : undefined}
          loading={busy}
          icon={block ? <Ban size={16} aria-hidden="true" /> : <Flag size={16} aria-hidden="true" />}
        >
          {reportSubmitLabel(true, block)}
        </Button>
      </div>
    </form>
  );
}
export function ReportDialog({ person, onClose, onBlocked }: { person: Person; onClose: () => void; onBlocked?: () => void }) {
  return (
    <Modal open onClose={onClose} title={`Report ${person.name}`}>
      <ReportForm person={person} onDone={onClose} onBlocked={onBlocked} onCancel={onClose} />
    </Modal>
  );
}

/** The two safety actions, always side by side. */
export function SafetyActions({ person, onBlocked }: { person: Person; onBlocked: () => void }) {
  const [open, setOpen] = useState(false);
  const block = useBlock();
  return (
    <div className="dt-safety-actions">
      <Button icon={<Flag size={16} />} onClick={() => setOpen(true)}>
        Report
      </Button>
      <Button icon={<Ban size={16} />} onClick={async () => (await block(person)) && onBlocked()}>
        Block
      </Button>
      {open && <ReportDialog person={person} onClose={() => setOpen(false)} onBlocked={onBlocked} />}
    </div>
  );
}
