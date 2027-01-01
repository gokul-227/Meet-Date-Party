// Product analytics taxonomy (docs/analytics/EVENTS.md), shared by the browser and the server.
// Names are object_action. Each event has a property allow-list; values must be booleans, small numbers or
// short lowercase tokens, and keys with a vocabulary accept only listed values. So no names, emails,
// messages, profile text, photos, dating details, search words or places below city can be sent.

export const EVENT_PROPERTIES = {
  // interactions (browser)
  landing_viewed: ["page", "referrer"],
  signup_started: ["method"],
  onboarding_started: ["step"],
  feature_used: ["feature"],
  // state changes (server)
  signup_completed: ["method", "referred", "utm_source", "utm_medium", "utm_campaign", "utm_content"],
  email_verified: ["method"],
  onboarding_completed: [],
  first_value_reached: ["value"],
  search_performed: ["area", "results", "filters"],
  support_requested: ["channel"],
  referral_attributed: [],
  integration_used: ["integration", "action"],
  returning_session: ["days_since_signup"],
  subscription_started: ["plan"],
  subscription_converted: ["plan"],
  subscription_cancelled: ["plan"],
} as const satisfies Record<string, readonly string[]>;

export type EventName = keyof typeof EVENT_PROPERTIES;
export const EVENT_NAMES = Object.keys(EVENT_PROPERTIES) as EventName[];
export const CLIENT_EVENTS = ["landing_viewed", "signup_started", "onboarding_started", "feature_used"] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];
export const ANONYMOUS_EVENTS: readonly ClientEvent[] = ["landing_viewed", "signup_started"];
// Recorded at most once per person (returning_session: once per UTC day, never on the sign-up day).
export const ONCE_EVENTS = ["email_verified", "onboarding_completed", "first_value_reached", "returning_session"] as const;

export const VOCABULARY: Record<string, readonly string[]> = {
  page: ["home", "events", "city", "ideas", "communities", "outings", "join", "legal", "other"],
  referrer: ["direct", "search", "social", "internal", "other"],
  method: ["email_code", "google", "microsoft", "oauth"],
  step: ["profile", "welcome"],
  feature: ["home", "events", "outings", "communities", "messages", "dating", "ideas", "saved", "invite", "settings", "creator", "notifications", "search"],
  value: ["rsvp", "outing_created", "outing_joined"],
  area: ["events", "venues", "communities", "people", "all"],
  channel: ["contact_form", "email", "other"],
  integration: ["calendar_feed", "slack"],
  action: ["created", "linked", "rotated"],
  plan: ["creator", "tier", "other"],
  days_since_signup: ["d1", "d2_7", "d8_30", "d31_plus"],
};

const TOKEN = /^[a-z0-9][a-z0-9_.-]{0,39}$/;

export function token(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toLowerCase().replace(/[\s+]+/g, "_");
  return TOKEN.test(cleaned) ? cleaned : null;
}

export type Props = Record<string, string | number | boolean>;

/** Only the event's allow-listed properties, with token-like values (vocabulary-checked where one exists). */
export function allowedProperties(name: string, props: Record<string, unknown> = {}): Props {
  const keys: readonly string[] = (EVENT_PROPERTIES as Record<string, readonly string[]>)[name] ?? [];
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    if (!keys.includes(key)) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "number") {
      if (Number.isFinite(value) && value >= 0 && value <= 1_000_000) out[key] = Math.round(value);
    } else {
      const t = token(value);
      if (t && (!VOCABULARY[key] || VOCABULARY[key].includes(t))) out[key] = t;
    }
  }
  return out;
}

export function daysBucket(days: number): string {
  return days <= 1 ? "d1" : days <= 7 ? "d2_7" : days <= 30 ? "d8_30" : "d31_plus";
}

export const ATTRIBUTION_HEADER = "x-mdp-attribution";
export const ATTRIBUTION_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;

/** utm_source/medium/campaign/content as tokens; utm_term (search words) and anything else is dropped. */
export function parseAttribution(raw: string | null | undefined): Record<string, string> {
  if (!raw || raw.length > 600) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(raw)) {
    if ((ATTRIBUTION_KEYS as readonly string[]).includes(key) && !(key in out)) {
      const t = token(value);
      if (t) out[key] = t;
    }
  }
  return out;
}
