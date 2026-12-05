"use client";
// Gated detail teaser (attendee and member lists): the count plus blurred placeholder avatars and a sign-up CTA.
// The avatars are decorative gradients, never real people, so nothing private reaches signed-out visitors or crawlers.
import { Lock } from "lucide-react";
import { GateButton } from "./provider";
import type { GateRequest } from "@/lib/auth-gate/intent";

const HUES = [346, 20, 280, 200, 160, 40];

export function SignupTeaser({ count, noun, cta, ...req }: GateRequest & { count: number; noun: [string, string]; cta: string }) {
  const shown = Math.min(Math.max(count, 3), 6);
  return (
    <div className="gate-teaser">
      <div className="gate-teaser__faces" aria-hidden="true">
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} className="gate-teaser__face" style={{ background: `linear-gradient(135deg, hsl(${HUES[i]} 70% 62%), hsl(${HUES[i] + 30} 70% 45%))` }} />
        ))}
      </div>
      <p className="gate-teaser__count">
        <strong>{count.toLocaleString()}</strong> {count === 1 ? noun[0] : noun[1]}
      </p>
      <GateButton {...req} className="ui-btn ui-btn--soft ui-btn--sm gate-teaser__cta">
        <Lock size={14} aria-hidden="true" /> {cta}
      </GateButton>
    </div>
  );
}
