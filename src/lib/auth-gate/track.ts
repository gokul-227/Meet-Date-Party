// Gate funnel telemetry: gate shown -> sign-up started -> sign-up completed, per action type.
// Cloudflare Web Analytics has no custom events, so the counts go to the GateEvent table via /api/gate-events
// (anonymous, rate limited, no personal data: event type, action and method only).
import type { GateAction } from "./intent";

export type GateEventType = "shown" | "started" | "completed" | "prompt_shown" | "prompt_clicked";

export function trackGate(type: GateEventType, action: GateAction | "prompt", detail: { path?: string; method?: string } = {}) {
  if (typeof window === "undefined" || action === "dating" || action === "message") return;
  const body = JSON.stringify({ type, action, method: detail.method ?? "" });
  void fetch("/api/gate-events", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
