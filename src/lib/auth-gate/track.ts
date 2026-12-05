// Gate funnel telemetry: gate shown -> sign-up started -> sign-up completed, per action type.
// Cloudflare Web Analytics has no custom events, so the counts go to the GateEvent table via /api/gate-events
// (anonymous, rate limited, no personal data: event type, action, page path only).
import type { GateAction } from "./intent";

export type GateEventType = "shown" | "started" | "completed" | "prompt_shown" | "prompt_clicked";

export function trackGate(type: GateEventType, action: GateAction | "prompt", detail: { path?: string; method?: string } = {}) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({ type, action, path: (detail.path ?? location.pathname).slice(0, 200), method: detail.method ?? "" });
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.("/api/gate-events", blob)) return;
  } catch {
    /* fall through */
  }
  void fetch("/api/gate-events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}
