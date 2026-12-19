"use client";
// Gated detail teaser (attendee and member lists): the count plus blurred placeholder avatars and a sign-up CTA.
// The avatars are decorative shapes, never real people, so nothing private reaches signed-out visitors or crawlers.
import { Lock } from "lucide-react";
import { GateButton } from "./provider";
import type { GateRequest } from "@/lib/auth-gate/intent";


export function SignupTeaser({ count, noun, cta, emptyText = "No one yet. Be the first.", ...req }: GateRequest & { count: number; noun: [string, string]; cta: string; emptyText?: string }) {
  // LIVE-008: one placeholder face per real person (max 6), none at all when nobody has responded yet.
  const shown = Math.min(Math.max(count, 0), 6);
  return (
    <div className="gate-teaser">
      {shown > 0 && (
        <div className="gate-teaser__faces" aria-hidden="true">
          {Array.from({ length: shown }, (_, i) => (
            <span key={i} className="gate-teaser__face" />
          ))}
        </div>
      )}
      <p className="gate-teaser__count">
        {count > 0 ? (
          <>
            <strong>{count.toLocaleString("en-GB")}</strong> {count === 1 ? noun[0] : noun[1]}
          </>
        ) : (
          <>{emptyText}</>
        )}
      </p>
      <GateButton {...req} className="ui-btn ui-btn--soft ui-btn--sm gate-teaser__cta">
        <Lock size={14} aria-hidden="true" /> {cta}
      </GateButton>
    </div>
  );
}
