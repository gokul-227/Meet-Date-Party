"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Heart, RotateCcw, Star, X } from "lucide-react";
import type { Profile } from "./api";

export type SwipeKind = "like" | "pass" | "interest";

/** Fraction of the card width (or height for up) a drag must travel to commit. */
const COMMIT = 0.3;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * Card stack: drag the top card left (pass), right (like) or up (enhanced interest). The labelled buttons and the
 * keyboard shortcuts do the same thing. `canInterest` false sends the tap to `onLocked` instead of the server.
 */
export function SwipeDeck({
  profiles,
  busy,
  canRewind,
  canInterest,
  keyboardEnabled = true,
  onAction,
  onLocked,
  onRewind,
  renderCard,
}: {
  profiles: Profile[];
  busy: boolean;
  canRewind: boolean;
  canInterest: boolean;
  keyboardEnabled?: boolean;
  onAction: (kind: SwipeKind, p: Profile) => Promise<void> | void;
  onLocked: () => void;
  onRewind: () => Promise<void> | void;
  renderCard: (p: Profile) => React.ReactNode;
}) {
  const top = profiles[0];
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [cardW, setCardW] = useState(360);
  const [leaving, setLeaving] = useState<SwipeKind | null>(null);
  const [announce, setAnnounce] = useState("");

  const commit = useCallback(
    async (kind: SwipeKind) => {
      if (!top || busy || leaving) return;
      if (kind === "interest" && !canInterest) {
        setDrag({ x: 0, y: 0 });
        onLocked();
        return;
      }
      setAnnounce(
        `${kind === "pass" ? "Passed on" : kind === "like" ? "Liked" : "Sent enhanced interest to"} ${top.name}`,
      );
      if (!reducedMotion()) {
        setLeaving(kind);
        await new Promise((r) => setTimeout(r, 220));
      }
      try {
        await onAction(kind, top);
      } finally {
        setLeaving(null);
        setDrag({ x: 0, y: 0 });
      }
    },
    [top, busy, leaving, canInterest, onAction, onLocked],
  );
  const rewind = useCallback(async () => {
    if (!canRewind || busy) return;
    await onRewind();
    setAnnounce("Brought back your last pass");
  }, [canRewind, busy, onRewind]);

  useEffect(() => {
    if (!keyboardEnabled) return;
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (isTypingTarget(e.target)) return;
      if (document.querySelector('[aria-modal="true"], dialog[open], [role="menu"]')) return;
      const map: Record<string, () => void> = {
        ArrowLeft: () => commit("pass"),
        ArrowRight: () => commit("like"),
        ArrowUp: () => commit("interest"),
        Backspace: () => rewind(),
      };
      const fn = map[e.key];
      if (!fn) return;
      e.preventDefault();
      fn();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboardEnabled, commit, rewind]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (busy || leaving || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button,a,input,textarea,select")) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    setCardW(e.currentTarget.offsetWidth || 360);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    const w = e.currentTarget.offsetWidth || 360,
      h = e.currentTarget.offsetHeight || 560;
    if (drag.x > w * COMMIT) void commit("like");
    else if (drag.x < -w * COMMIT) void commit("pass");
    else if (drag.y < -h * COMMIT && Math.abs(drag.x) < w * COMMIT) void commit("interest");
    else setDrag({ x: 0, y: 0 });
  }

  const ratio = (v: number) => Math.max(0, Math.min(1, v / (cardW * COMMIT)));
  const like = ratio(drag.x),
    pass = ratio(-drag.x),
    up = ratio(-drag.y) * (1 - Math.max(like, pass));
  const style: React.CSSProperties =
    !leaving && (drag.x || drag.y)
      ? {
          transform: `translate(${drag.x}px, ${drag.y}px) rotate(${Math.max(-8, Math.min(8, drag.x / 30))}deg)`,
          transition: "none",
        }
      : {};
  if (!top) return null;
  return (
    <div className="dt-deck">
      <div className="dt-deck__stack">
        {profiles[1] && (
          <div key={profiles[1].id} className="dt-deck__card is-behind" aria-hidden="true" inert>
            {renderCard(profiles[1])}
          </div>
        )}
        <div
          key={top.id}
          className={"dt-deck__card is-top" + (leaving ? " is-leaving-" + leaving : "")}
          style={style}
          role="group"
          aria-roledescription="profile card"
          aria-label={`${top.name}${top.age ? ", " + top.age : ""}. Drag right to like, left to pass, up for enhanced interest.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            start.current = null;
            setDrag({ x: 0, y: 0 });
          }}
        >
          {renderCard(top)}
          <span className="dt-cue dt-cue--like" style={{ opacity: like }} aria-hidden="true">
            <Heart size={22} fill="currentColor" /> Like
          </span>
          <span className="dt-cue dt-cue--pass" style={{ opacity: pass }} aria-hidden="true">
            <X size={22} /> Pass
          </span>
          <span className="dt-cue dt-cue--interest" style={{ opacity: up }} aria-hidden="true">
            <Star size={22} /> Interest
          </span>
        </div>
      </div>
      <div className="dt-deck__actions" role="toolbar" aria-label="Respond to profile">
        <button
          type="button"
          className="dt-act dt-act--rewind"
          aria-label={canRewind ? "Undo last pass (Backspace)" : "Undo is not available: no recent pass"}
          title={canRewind ? "Undo last pass" : "No recent pass to undo"}
          disabled={!canRewind || busy}
          onClick={rewind}
        >
          <RotateCcw size={20} />
        </button>
        <button type="button" className="dt-act" aria-label="Pass (Left arrow)" title="Pass (Left arrow)" disabled={busy} onClick={() => commit("pass")}>
          <X size={22} /> Pass
        </button>
        <button
          type="button"
          className="dt-act dt-act--interest"
          aria-label="Interest: send enhanced interest (Up arrow)"
          title="Enhanced interest (Up arrow)"
          disabled={busy}
          onClick={() => commit("interest")}
        >
          <Star size={20} /> Interest
        </button>
        <button type="button" className="dt-act dt-act--like" aria-label="Like (Right arrow)" title="Like (Right arrow)" disabled={busy} onClick={() => commit("like")}>
          <Heart size={20} fill="currentColor" /> Like
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
