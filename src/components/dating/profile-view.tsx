"use client";
// How a member looks to others: the photo card and the details beside (or under) it.
import React, { useState } from "react";
import { Briefcase, ChevronLeft, ChevronRight, GraduationCap, Languages, MapPin, MessageSquareHeart, Search, Sparkles, Sun, User, type LucideIcon } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import type { Profile } from "./api";
import { INTENTION_LABELS, PROMPT_TEXT } from "./options";
import { NameLine, Photo, placeLine } from "./parts";
import { SafetyActions } from "./report";

export type ReactTarget = { kind: "prompt" | "photo"; ref: string };
export type OnReact = (target: ReactTarget, comment?: string) => Promise<void>;

export function IntentBadge({ value }: { value?: string | null }) {
  return value ? <span className="dt-intent">{INTENTION_LABELS[value] || value}</span> : null;
}

/** Photo gallery with name, age and place on the picture. */
export function PhotoCard({ p, fill, children }: { p: Profile; fill?: boolean; children?: React.ReactNode }) {
  const [index, setIndex] = useState(0);
  const n = p.photos?.length || 0;
  const shown = Math.min(index, Math.max(0, n - 1));
  return (
    <div className={cx("dt-photo", fill && "dt-photo--fill")}>
      <Photo p={p} index={shown} />
      {n > 1 && (
        <>
          <div className="dt-photo__bars" aria-hidden="true">
            {p.photos.map((x, i) => (
              <span key={x.id} className={i === shown ? "is-on" : ""} />
            ))}
          </div>
          <button type="button" className="dt-photo__nav is-prev" aria-label="Previous photo" disabled={!shown} onClick={() => setIndex(shown - 1)}>
            <ChevronLeft size={22} />
          </button>
          <button type="button" className="dt-photo__nav is-next" aria-label="Next photo" disabled={shown === n - 1} onClick={() => setIndex(shown + 1)}>
            <ChevronRight size={22} />
          </button>
        </>
      )}
      <div className="dt-photo__label">
        <IntentBadge value={p.intention} />
        <h2>
          <NameLine p={p} />
        </h2>
        {placeLine(p) && (
          <p>
            <MapPin size={15} aria-hidden="true" />
            {placeLine(p)}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

const ATTRIBUTE_ICONS: Record<string, LucideIcon> = {
  "Looking for": Search,
  "My ideal Sunday": Sun,
  Languages,
  Lifestyle: Sparkles,
  Job: Briefcase,
  School: GraduationCap,
};

/** Bio, facts, interests and prompts. With `onReact`, each prompt and the main photo can be liked with a comment. */
export function ProfileDetails({
  p,
  title,
  onReact,
  safety,
  own,
}: {
  p: Profile;
  title?: string;
  onReact?: OnReact;
  /** Called after the member blocks this person; also turns on the report and block buttons. */
  safety?: () => void;
  own?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false);
  const identity = [p.pronouns, p.gender_identity, p.orientation].filter(Boolean).join(" · ");
  const facts = Object.entries(p.attributes || {}).filter(([, v]) => v);
  const react = (key: string, target: ReactTarget, label: string) =>
    onReact &&
    (open === key ? (
      <form
        className="dt-react"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onReact(target, text.trim() || undefined);
            setOpen(null);
            setText("");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Input
          label="Add a comment (optional)"
          value={text}
          maxLength={300}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          placeholder="Say what you liked"
        />
        <div className="dt-actions-end">
          <Button onClick={() => setOpen(null)}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            Send like
          </Button>
        </div>
      </form>
    ) : (
      <button
        type="button"
        className="dt-react-open"
        aria-label={label}
        onClick={() => {
          setText("");
          setOpen(key);
        }}
      >
        <MessageSquareHeart size={16} aria-hidden="true" /> Like or comment
      </button>
    ));
  return (
    <section className="dt-card dt-details" aria-label={own ? "Your profile details" : `About ${p.name}`}>
      <h2 className="dt-details__title">{title ?? `About ${p.name}`}</h2>
      {p.bio ? <p className="dt-details__bio">{p.bio}</p> : <p className="dt-muted">{own ? "You have not written anything yet." : "No introduction yet."}</p>}
      {(identity || facts.length > 0) && (
        <ul className="dt-facts">
          {identity && (
            <li>
              <User size={20} aria-hidden="true" />
              <span>
                <small>Identity</small>
                {identity}
              </span>
            </li>
          )}
          {facts.map(([k, v]) => {
            const Icon = ATTRIBUTE_ICONS[k] ?? Sparkles;
            return (
              <li key={k}>
                <Icon size={20} aria-hidden="true" />
                <span>
                  <small>{k}</small>
                  {v}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {p.interests?.length > 0 && (
        <>
          <h3>Interests</h3>
          <ul className="dt-chips">
            {p.interests.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      {(p.prompts || [])
        .filter((x: { answer: string }) => x.answer.trim())
        .map((x: { id: string; answer: string }) => (
          <div className="dt-prompt" key={x.id}>
            <h3>{PROMPT_TEXT[x.id] || x.id}</h3>
            <p>{x.answer}</p>
            {react("prompt:" + x.id, { kind: "prompt", ref: x.id }, "Like or comment on: " + (PROMPT_TEXT[x.id] || x.id))}
          </div>
        ))}
      {onReact && p.photos?.[0] && (
        <div className="dt-prompt">
          <h3>Main photo</h3>
          {react("photo", { kind: "photo", ref: p.photos[0].id }, "Like or comment on the main photo")}
        </div>
      )}
      {safety && <SafetyActions person={p} onBlocked={safety} />}
    </section>
  );
}

/** Full profile in a dialog, for matches and chat where the profile page is not available. */
export function ProfileDialog({ p, onClose, onBlocked }: { p: Profile; onClose: () => void; onBlocked: () => void }) {
  return (
    <Modal open onClose={onClose} title={p.name}>
      <div className="dt-dialog-profile">
        <PhotoCard p={p} />
        <ProfileDetails p={p} safety={onBlocked} />
      </div>
    </Modal>
  );
}
