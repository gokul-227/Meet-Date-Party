"use client";
// "Share" / "Invite friends" button with its dialog. Signed out it shares the plain link; members can add their own
// invite code so they see who joined (/invite).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Share2 } from "lucide-react";
import { useAuthState } from "@/components/auth-gate";
import { Modal } from "@/components/ui";
import { api } from "@/lib/client";
import { withRef } from "@/lib/share";
import { SharePanel } from "./share-panel";

export type ShareButtonProps = {
  /** Same-site path of the page to share. */
  path: string;
  title: string;
  /** Message sent along with the link. */
  text?: string;
  label?: string;
  className?: string;
  /** Heading of the dialog. */
  heading?: string;
  /** Extra information above the link, e.g. who can open it. */
  note?: string;
  /** Round icon button: the label becomes the accessible name and tooltip. */
  iconOnly?: boolean;
};

export function ShareButton({ path, title, text, label = "Share", className = "ui-btn ui-btn--secondary", heading, note, iconOnly }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)} aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined}>
        <Share2 size={18} aria-hidden="true" /> {iconOnly ? null : label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={heading ?? label}>
        {open && <ShareBody path={path} title={title} text={text} note={note} />}
      </Modal>
    </>
  );
}

function ShareBody({ path, title, text, note }: Pick<ShareButtonProps, "path" | "title" | "text" | "note">) {
  const { signedIn } = useAuthState();
  const [code, setCode] = useState<string | null>(null);
  const [settled, setSettled] = useState(!signedIn);
  const [mine, setMine] = useState(true);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    api<{ code: string }>("invites/link", {})
      .then((r) => live && setCode(r.code))
      .catch(() => {}) // without a code the plain link still works
      .finally(() => live && setSettled(true));
    return () => {
      live = false;
    };
  }, [signedIn]);
  return (
    <div className="share-body">
      <p className="share-body__what">{title}</p>
      {note && <p className="share-body__note">{note}</p>}
      {settled ? (
        <SharePanel url={window.location.origin + withRef(path, mine ? code : null)} title={title} text={text} />
      ) : (
        <p className="share-body__invite" role="status">
          Preparing your link…
        </p>
      )}
      {code && (
        <div className="share-body__invite">
          <label>
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Use my invite link
          </label>
          <p>
            People who open it see your first name. <Link href="/invite">See who joined</Link>
          </p>
        </div>
      )}
    </div>
  );
}
