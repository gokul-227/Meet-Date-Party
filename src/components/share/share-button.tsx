"use client";
// "Share" / "Invite friends" button with its dialog. Works signed out (plain link).
import { useState } from "react";
import { Share2 } from "lucide-react";
import { Modal } from "@/components/ui";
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
};

export function ShareButton({ path, title, text, label = "Share", className = "ui-btn ui-btn--secondary", heading, note }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Share2 size={18} aria-hidden="true" /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={heading ?? label}>
        {open && <ShareBody path={path} title={title} text={text} note={note} />}
      </Modal>
    </>
  );
}

function ShareBody({ path, title, text, note }: Pick<ShareButtonProps, "path" | "title" | "text" | "note">) {
  return (
    <div className="share-body">
      <p className="share-body__what">{title}</p>
      {note && <p className="share-body__note">{note}</p>}
      <SharePanel url={window.location.origin + path} title={title} text={text} />
    </div>
  );
}
