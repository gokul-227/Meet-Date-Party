"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Heart, Star, X, RotateCcw } from "lucide-react";
import type { Profile } from "./api";
import "./swipe-deck.css";

export type SwipeKind = "like" | "pass" | "interest";

/** Fraction of the card width (or height for up) a drag must travel to commit. */
const COMMIT = 0.3;

function reducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
  );
}

/**
 * Swipe card stack: drag the top card left (pass), right (like) or up
 * (enhanced interest). Buttons and keyboard shortcuts do the same thing.
 */
export function SwipeDeck({
  profiles,
  busy,
  canRewind,
  keyboardEnabled = true,
  onAction,
  onRewind,
  renderCard,
}: {
  profiles: Profile[];
  busy: boolean;
  canRewind: boolean;
  keyboardEnabled?: boolean;
  onAction: (kind: SwipeKind, p: Profile) => Promise<void> | void;
  onRewind: () => Promise<void> | void;
  renderCard: (p: Profile) => React.ReactNode;
}) {
  const top = profiles[0];
  const cardRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [cardW, setCardW] = useState(360);
  const [leaving, setLeaving] = useState<SwipeKind | null>(null);
  const [hintOpen, setHintOpen] = useState(true);
  const [announce, setAnnounce] = useState("");

  const commit = useCallback(
    async (kind: SwipeKind) => {
      if (!top || busy || leaving) return;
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
    [top, busy, leaving, onAction],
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
      if (document.querySelector('[aria-modal="true"]')) return;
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
    if ((e.target as HTMLElement).closest("button,a,input,textarea,select"))
      return;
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
    const w = e.currentTarget.offsetWidth || 360;
    const h = e.currentTarget.offsetHeight || 560;
    if (drag.x > w * COMMIT) commit("like");
    else if (drag.x < -w * COMMIT) commit("pass");
    else if (drag.y < -h * COMMIT && Math.abs(drag.x) < w * COMMIT)
      commit("interest");
    else setDrag({ x: 0, y: 0 });
  }

  const w = cardW;
  const likeO = Math.max(0, Math.min(1, drag.x / (w * COMMIT)));
  const nopeO = Math.max(0, Math.min(1, -drag.x / (w * COMMIT)));
  const superO = Math.max(0, Math.min(1, -drag.y / (w * COMMIT))) * (1 - Math.max(likeO, nopeO));
  const dragging = drag.x !== 0 || drag.y !== 0;
  const style: React.CSSProperties = leaving
    ? {}
    : dragging
      ? {
          transform: `translate(${drag.x}px, ${drag.y}px) rotate(${Math.max(-15, Math.min(15, drag.x / 20))}deg)`,
          transition: "none",
        }
      : {};

  return (
    <div className="swipe-deck">
      <div className="swipe-stack" aria-live="off">
        {profiles
          .slice(1, 3)
          .reverse()
          .map((p, i, arr) => (
            <div
              key={p.id}
              className={"swipe-card behind depth-" + (arr.length - i)}
              aria-hidden="true"
              inert
            >
              {renderCard(p)}
            </div>
          ))}
        {top && (
          <div
            key={top.id}
            ref={cardRef}
            className={"swipe-card top" + (leaving ? " leaving-" + leaving : "")}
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
            <span className="swipe-stamp like" style={{ opacity: likeO }} aria-hidden="true">
              LIKE
            </span>
            <span className="swipe-stamp nope" style={{ opacity: nopeO }} aria-hidden="true">
              PASS
            </span>
            <span className="swipe-stamp super" style={{ opacity: superO }} aria-hidden="true">
              INTEREST
            </span>
            {renderCard(top)}
          </div>
        )}
      </div>
      <div className="actions" role="toolbar" aria-label="Respond to profile">
        <button
          className="action rewind"
          aria-label={
            canRewind ? "Rewind last pass (Backspace)" : "Rewind unavailable: no recent pass"
          }
          title={canRewind ? "Rewind last pass" : "No recent pass to rewind"}
          disabled={!canRewind || busy}
          onClick={rewind}
        >
          <RotateCcw size={20} />
        </button>
        <button
          className="action pass"
          aria-label="Pass (Left arrow)"
          disabled={busy || !top}
          onClick={() => commit("pass")}
        >
          <X size={29} />
        </button>
        <button
          className="action super"
          aria-label="Enhanced interest (Up arrow)"
          disabled={busy || !top}
          onClick={() => commit("interest")}
        >
          <Star size={25} />
        </button>
        <button
          className="action like"
          aria-label="Like (Right arrow)"
          disabled={busy || !top}
          onClick={() => commit("like")}
        >
          <Heart size={30} fill="currentColor" />
        </button>
      </div>
      {hintOpen && (
        <div className="swipe-hint" role="note" aria-label="Keyboard shortcuts">
          <span>
            <kbd>←</kbd> pass · <kbd>→</kbd> like · <kbd>↑</kbd> interest ·{" "}
            <kbd>Backspace</kbd> rewind
          </span>
          <button
            className="text-button"
            aria-label="Dismiss keyboard shortcut hint"
            onClick={() => setHintOpen(false)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
