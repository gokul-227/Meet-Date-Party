"use client";
// A person's name and picture in a list (networking, people looking for company). Members without a creator page
// have no page of their own, so this opens a short card in place: what the list already shows, Message, and
// Report or block. Nothing here is fetched or shown beyond what the list was allowed to show.
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { Modal } from "@/components/ui";
import { MessageButton } from "@/components/discovery/message-button";
import { ReportButton } from "@/components/safety/report-or-block";
import type { UserCard } from "@/components/discovery/soc-ui";
import "./people.css";

export function PersonLink({ user, children, details, className, title, onBlocked }: { user: UserCard; children: ReactNode; details?: ReactNode; className?: string; title?: string; onBlocked?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`ppl-person${className ? ` ${className}` : ""}`} title={title} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && (
        <Modal open title={user.name} onClose={() => setOpen(false)}>
          <div className="ppl-card">
            <Avatar user={user} large />
            {details}
          </div>
          <div className="ppl-card__actions">
            <MessageButton userId={user.id} name={user.name} />
            <ReportButton
              targetType="USER"
              targetId={user.id}
              person={user}
              label="Report or block"
              onBlocked={() => {
                setOpen(false);
                onBlocked?.();
              }}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
