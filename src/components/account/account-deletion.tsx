"use client";
// Settings › Account: download my data (GET /api/account/export) and delete my account (POST /api/account/delete,
// 30-day grace period; restore at /account/restore). Server side: src/lib/account/deletion.ts.
import { useState } from "react";
import Link from "next/link";
import { Download, Trash2 } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import { api } from "@/lib/client";
import "./account-deletion.css";

export const GRACE_DAYS = 30;
/** The address of an account just deleted on this device, so the restore page need not ask for it (this tab only). */
export const RESTORE_EMAIL_KEY = "mdp_restore_email";
const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function AccountSection({ email, icon }: { email?: string; /** Drawn before the heading (the settings card tile). */ icon?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [purgeOn, setPurgeOn] = useState("");

  async function confirmDelete() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ scheduledFor: string }>("account/delete", { confirmation: typed });
      if (email) sessionStorage.setItem(RESTORE_EMAIL_KEY, email);
      location.assign("/account/restore?scheduled=" + encodeURIComponent(r.scheduledFor));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <h2 id="acc-account" className={icon ? "set-title" : undefined}>{icon}Your data and account</h2>
      <p className="acc-hint">
        Download a copy of your data as a JSON file: profile, posts, comments, messages you sent, events, RSVPs,
        subscriptions and payment records, your dating profile and links to your uploaded media.
      </p>
      <div className="acc-row">
        <a className="ui-btn ui-btn--secondary" href="/api/account/export" download>
          <Download size={18} aria-hidden="true" /> Download my data
        </a>
      </div>
      <div className="acc-danger-zone">
        <h3>Delete account</h3>
        <p className="acc-hint">
          Your profile, posts and dating profile are hidden right away and you are signed out everywhere. You have{" "}
          {GRACE_DAYS} days to change your mind; after that your data is erased for good.
        </p>
        <p className="acc-hint">
          Only leaving dating? <Link href="/dating/settings#account">Delete just your dating profile</Link>.
        </p>
        <Button
          className="ui-btn--danger acc-danger-btn"
          icon={<Trash2 size={18} />}
          onClick={() => {
            setPurgeOn(longDate(new Date(Date.now() + GRACE_DAYS * 86_400_000)));
            setOpen(true);
          }}
        >
          Delete account
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Delete your account?"
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={busy}>
              Keep my account
            </Button>
            <Button variant="primary" className="ui-btn--danger acc-danger-btn" icon={<Trash2 size={18} />} loading={busy} disabled={typed !== "DELETE"} onClick={confirmDelete}>
              Delete account
            </Button>
          </>
        }
      >
        <p>What happens:</p>
        <ul className="acc-danger-list">
          <li>Right now: your profile, posts, comments and dating profile are hidden, renewals stop, and you are signed out on every device.</li>
          <li>
            Until <strong>{purgeOn}</strong>: sign in again at <Link href="/account/restore">/account/restore</Link> with an email code to
            cancel and get everything back.
          </li>
          <li>
            After that: your profile, posts, comments, RSVPs, uploads and dating data (photos, likes, date of birth) are
            permanently deleted, and any dating subscription is cancelled. Messages you sent are erased and show as
            &quot;Message deleted&quot;. Events, organizer pages and communities you created stay, shown as &quot;Deleted user&quot;.
          </li>
          <li>Payment, payout and report records are kept in anonymised form where the law requires it.</li>
        </ul>
        <p>Download your data first if you want a copy.</p>
        <Input label='Type DELETE to confirm' value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        {error && (
          <p role="alert" className="acc-error">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
