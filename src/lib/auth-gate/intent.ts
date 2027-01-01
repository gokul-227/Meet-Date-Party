// Sign-up gate (browse freely, act after signing up): the action catalogue, contextual copy and the pending
// "intent" that is stored in sessionStorage before sign-in and replayed when the visitor comes back.
// Pure module (no React), so it is unit-tested directly (tests/auth-gate.test.ts).

export const GATE_ACTIONS = [
  "rsvp",
  "interested",
  "going",
  "save",
  "share",
  "tickets",
  "follow",
  "join",
  "create",
  "comment",
  "like",
  "react",
  "message",
  "report",
  "subscribe",
  "tip",
  "unlock",
  "review",
  "claim",
  "dating",
  "go-together",
  "calendar",
  "personalise",
  "members",
  "attendees",
  "search-people",
  "other",
] as const;
export type GateAction = (typeof GATE_ACTIONS)[number];

/** Verb phrase used in "Sign up to …" when the caller gives no specific label. */
const VERBS: Record<GateAction, string> = {
  rsvp: "RSVP",
  interested: "mark yourself interested",
  going: "say you're going",
  save: "save this",
  share: "share with friends",
  tickets: "get tickets",
  follow: "follow",
  join: "join",
  create: "create",
  comment: "comment",
  like: "like this",
  react: "react",
  message: "send messages",
  report: "report this",
  subscribe: "subscribe",
  tip: "send a tip",
  unlock: "unlock this post",
  review: "write a review",
  claim: "claim this listing",
  dating: "start dating",
  "go-together": "find people to go with",
  calendar: "use your calendar",
  personalise: "save your preferences",
  members: "see the members",
  attendees: "see who's going",
  "search-people": "search people",
  other: "continue",
};

export const isGateAction = (v: unknown): v is GateAction => typeof v === "string" && (GATE_ACTIONS as readonly string[]).includes(v);

/** What the gate does after sign-in. `api` repeats a POST, `nav` opens a page, `none` just returns the visitor. */
export type IntentPayload =
  | { kind: "api"; path: string; body: unknown }
  | { kind: "nav"; href: string }
  | { kind: "none" };

export type GateRequest = {
  action: GateAction;
  /** Object of the action, e.g. "Knock2 at Berghain". */
  target?: string;
  /** Full override for the headline, e.g. "Sign up to RSVP to Knock2 at Berghain". */
  title?: string;
  payload?: IntentPayload;
};

export type Intent = {
  v: 1;
  action: GateAction;
  title: string;
  returnTo: string;
  payload: IntentPayload;
  at: number;
};

export const EVENT_INTENTS = ["going", "interested", "save"] as const;
export type EventIntent = (typeof EVENT_INTENTS)[number];
export const isEventIntent = (v: unknown): v is EventIntent =>
  typeof v === "string" && (EVENT_INTENTS as readonly string[]).includes(v);

/** Maps a gate request to a URL-safe event intent param (`intent=going|interested|save`) so it survives OAuth / new-tab redirects. */
export function intentParamFor(req: GateRequest): EventIntent | null {
  if (req.action === "going") return "going";
  if (req.action === "interested") return "interested";
  if (req.action === "save") return "save";
  if (req.action === "rsvp") {
    const p = req.payload;
    if (p?.kind === "api" && /^\/?(api\/)?events\/[^/]+\/rsvp$/.test(p.path)) {
      const status = (p.body as { status?: unknown } | null)?.status;
      if (status === "INTERESTED") return "interested";
      if (status === "GOING" || status === undefined) return "going";
    }
    return "going";
  }
  return null;
}

/** Appends or replaces `intent=<going|interested|save>` on a safe same-origin relative path. */
export function withIntentParam(returnTo: string, intent: EventIntent | null): string {
  if (!safePath(returnTo) || !intent) return returnTo;
  const hashIdx = returnTo.indexOf("#");
  const hash = hashIdx >= 0 ? returnTo.slice(hashIdx) : "";
  const noHash = hashIdx >= 0 ? returnTo.slice(0, hashIdx) : returnTo;
  const qIdx = noHash.indexOf("?");
  const path = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
  const params = new URLSearchParams(qIdx >= 0 ? noHash.slice(qIdx + 1) : "");
  params.set("intent", intent);
  const qs = params.toString();
  return `${path}${qs ? `?${qs}` : ""}${hash}`;
}

export function readIntentParam(search: string): EventIntent | null {
  const v = new URLSearchParams(search).get("intent");
  return isEventIntent(v) ? v : null;
}

export function stripIntentParam(pathWithSearch: string): string {
  if (!safePath(pathWithSearch)) return "/";
  const hashIdx = pathWithSearch.indexOf("#");
  const hash = hashIdx >= 0 ? pathWithSearch.slice(hashIdx) : "";
  const noHash = hashIdx >= 0 ? pathWithSearch.slice(0, hashIdx) : pathWithSearch;
  const qIdx = noHash.indexOf("?");
  if (qIdx < 0) return pathWithSearch;
  const path = noHash.slice(0, qIdx);
  const params = new URLSearchParams(noHash.slice(qIdx + 1));
  params.delete("intent");
  const qs = params.toString();
  return `${path}${qs ? `?${qs}` : ""}${hash}`;
}

/** Human-friendly explicit confirmation prompt shown before applying a pending API action after sign-in. */
export function confirmCopyFor(
  intent: Pick<Intent, "action" | "title" | "payload">,
): { prompt: string; confirmLabel: string } {
  const p = intent.payload;
  const cleanPath = p.kind === "api" ? p.path.replace(/^\/?(api\/)?/, "").split("?")[0] : "";
  const label = intent.title.replace(/^(Sign up|Join free) to /, "");
  if (p.kind === "api" && /^events\/[^/]+\/rsvp$/.test(cleanPath)) {
    const status = (p.body as { status?: unknown } | null)?.status;
    if (status === "INTERESTED") {
      return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Mark interested" };
    }
    return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Confirm RSVP" };
  }
  if (p.kind === "api" && (cleanPath === "saved/toggle" || /^events\/[^/]+\/save$/.test(cleanPath) || /^venues\/[^/]+\/(favorite|save)$/.test(cleanPath))) {
    return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Save" };
  }
  if (p.kind === "api" && (/^(organizers|artists|venues)\/[^/]+\/follow$/.test(cleanPath) || cleanPath === "follow")) {
    return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Follow" };
  }
  if (p.kind === "api" && /^communities\/[^/]+\/join$/.test(cleanPath)) {
    return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Join" };
  }
  if (p.kind === "api" && /^outings\/[^/]+\/request$/.test(cleanPath)) {
    return { prompt: "You're signed in! Send your request to join this outing?", confirmLabel: "Send request" };
  }
  return { prompt: `You're signed in! Confirm: ${label}?`, confirmLabel: "Confirm" };
}

/** Human-friendly toast shown after a pending action is applied when returning signed in. */
export function toastForReplay(intent: Pick<Intent, "action" | "title" | "payload">, result?: unknown): string {
  const p = intent.payload;
  const cleanPath = p.kind === "api" ? p.path.replace(/^\/?(api\/)?/, "").split("?")[0] : "";
  if (p.kind === "api" && /^events\/[^/]+\/rsvp$/.test(cleanPath)) {
    const resStatus = (result as { status?: unknown } | null)?.status;
    const reqStatus = (p.body as { status?: unknown } | null)?.status;
    const status = typeof resStatus === "string" ? resStatus : typeof reqStatus === "string" ? reqStatus : "";
    if (status === "GOING") return "You're going";
    if (status === "INTERESTED") return "You're interested";
    if (status === "WAITLIST") return "You're on the waitlist";
    if (status === "PENDING_APPROVAL") return "Request sent";
    return "You're going";
  }
  if (p.kind === "api" && (cleanPath === "saved/toggle" || /^events\/[^/]+\/save$/.test(cleanPath))) {
    const saved = (result as { saved?: unknown } | null)?.saved;
    return saved === false ? "Removed from saved" : "Saved";
  }
  if (p.kind === "api" && /^outings\/[^/]+\/request$/.test(cleanPath)) return "Request sent. The host will answer soon.";
  const done = intent.title.replace(/^Sign up to /, "");
  return `Welcome! Done: ${done}.`;
}

export const INTENT_KEY = "mdp-gate-intent";
export const INTENT_TTL_MS = 30 * 60_000;

/** "Sign up to RSVP to Knock2 at Berghain", "Sign up to follow Berghain", "Sign up to continue". */
export function gateTitle(req: GateRequest): string {
  if (req.title) return req.title;
  const verb = VERBS[req.action] ?? VERBS.other;
  const target = req.target?.trim();
  if (!target) return `Sign up to ${verb}`;
  const joiner = req.action === "rsvp" ? " to " : req.action === "interested" ? " in " : req.action === "going" ? " to " : " ";
  const base = req.action === "save" ? "save" : req.action === "like" ? "like" : verb;
  return `Sign up to ${base}${joiner}${target}`;
}

/** Same-origin relative path only (no protocol-relative or backslash tricks). */
export const safePath = (p: unknown): p is string => typeof p === "string" && /^\/(?![/\\])/.test(p) && p.length <= 2000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const session = (): Store | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

export function saveIntent(req: GateRequest, returnTo: string, store: Store | null = session(), now = Date.now()): Intent | null {
  if (!store || !safePath(returnTo)) return null;
  const intent: Intent = { v: 1, action: req.action, title: gateTitle(req), returnTo, payload: req.payload ?? { kind: "none" }, at: now };
  try {
    store.setItem(INTENT_KEY, JSON.stringify(intent));
  } catch {
    return null;
  }
  return intent;
}

function parse(raw: string | null, now: number): Intent | null {
  if (!raw) return null;
  try {
    const i = JSON.parse(raw) as Intent;
    if (i?.v !== 1 || !isGateAction(i.action) || !safePath(i.returnTo) || typeof i.at !== "number") return null;
    if (now - i.at > INTENT_TTL_MS || i.at > now + 60_000) return null;
    const p = i.payload;
    if (p?.kind === "api" && (typeof p.path !== "string" || !replayable(p.path))) return null;
    if (p?.kind === "nav" && !safePath(p.href)) return null;
    if (!p || !["api", "nav", "none"].includes(p.kind)) return null;
    return i;
  } catch {
    return null;
  }
}

export function peekIntent(store: Store | null = session(), now = Date.now()): Intent | null {
  if (!store) return null;
  const i = parse(store.getItem(INTENT_KEY), now);
  if (!i) store.removeItem(INTENT_KEY);
  return i;
}

/**
 * Returns and clears the pending intent when the visitor is back on the page it was stored for (pathname match,
 * query ignored). An intent for another page is kept until it expires, so a detour through /welcome is fine.
 */
export function takeIntent(pathname: string, store: Store | null = session(), now = Date.now()): Intent | null {
  const i = peekIntent(store, now);
  if (!i) return null;
  if (i.returnTo.split(/[?#]/)[0] !== pathname) return null;
  store?.removeItem(INTENT_KEY);
  return i;
}

export const clearIntent = (store: Store | null = session()) => store?.removeItem(INTENT_KEY);

// ── API paths: which anonymous POSTs map to which gate action, and which may be repeated after sign-in ──
const API_RULES: [RegExp, GateAction][] = [
  [/^events\/[^/]+\/rsvp$/, "rsvp"],
  [/^events\/[^/]+\/(save|unsave)$/, "save"],
  [/^saved(\/|$)/, "save"],
  [/^venues\/[^/]+\/(favorite|unfavorite|follow|unfollow|save)$/, "save"],
  [/^venues\/[^/]+\/reviews/, "review"],
  [/^venues\/[^/]+\/claim$/, "claim"],
  [/^(organizers|artists|venues)\/[^/]+\/follow$/, "follow"],
  [/^follow$/, "follow"],
  [/^communities\/[^/]+\/(join|leave)$/, "join"],
  [/^communities$/, "create"],
  [/^communities\/[^/]+\/posts$/, "create"],
  [/^(go-together|outings)(\/|$)/, "go-together"],
  [/^social\/react$/, "react"],
  [/^social\/share$/, "share"],
  [/^social\/(comment|comments)/, "comment"],
  [/^comments\//, "comment"],
  [/^posts\/[^/]+\/like$/, "like"],
  [/^posts(\/|$)/, "create"],
  [/^stories(\/|$)/, "create"],
  [/^(chats|conversations)(\/|$)/, "message"],
  [/^(reports|reports-v2)(\/|$)/, "report"],
  [/^(subscriptions|tiers)(\/|$)/, "subscribe"],
  [/^tips(\/|$)/, "tip"],
  [/^ppv(\/|$)/, "unlock"],
  [/^events$/, "create"],
  [/^venues$/, "create"],
  [/^tickets(\/|$)/, "tickets"],
  [/^profile\/me/, "personalise"],
  [/^settings$/, "personalise"],
  [/^dating(\/|$)/, "dating"],
  [/^social\/comments/, "comment"],
];
/** Idempotent toggles that are safe to repeat once after sign-in. Creating content, payments and messages are not. */
const REPLAYABLE: RegExp[] = [
  /^events\/[^/]+\/rsvp$/,
  /^events\/[^/]+\/save$/,
  /^venues\/[^/]+\/(favorite|follow|save)$/,
  /^(organizers|artists|venues)\/[^/]+\/follow$/,
  /^communities\/[^/]+\/join$/,
  // A guest's answer to a shared outing link (components/outing-preview/ask-to-join.tsx). Sent only after the explicit
  // confirm tap; asking twice is refused by the membership rules, so it cannot create two requests.
  /^outings\/[^/]+\/request$/,
  /^saved\/toggle$/,
  /^social\/react$/,
  /^follow$/,
];
export const replayable = (path: string) => REPLAYABLE.some((r) => r.test(path.replace(/^\/?(api\/)?/, "").split("?")[0]));

export function actionForApi(path: string): GateAction {
  const p = path.replace(/^\/?(api\/)?/, "").split("?")[0];
  for (const [re, a] of API_RULES) if (re.test(p)) return a;
  return "other";
}
/** Paths whose 401 must never open the gate (sign-in itself, telemetry). */
export const ignoredApi = (path: string) => /^\/?(api\/)?(auth\/|gate-events|me$|unread-counts)/.test(path);

// ── prompts: page-view counter and 24 h dismissals ──
export const BAR_DISMISS_KEY = "mdp-join-bar-dismissed";
export const SLIDE_DISMISS_KEY = "mdp-join-slide-dismissed";
export const VIEWS_KEY = "mdp-gate-views";
export const DISMISS_MS = 24 * 3600_000;
export const SLIDE_AFTER_VIEWS = 3;

export function dismissedRecently(key: string, store: Store | null, now = Date.now()) {
  const at = Number(store?.getItem(key) ?? 0);
  return Number.isFinite(at) && at > 0 && now - at < DISMISS_MS;
}
export const dismiss = (key: string, store: Store | null, now = Date.now()) => {
  try {
    store?.setItem(key, String(now));
  } catch {
    /* storage full or blocked */
  }
};
/** The join bar waits until a visitor has opened this many detail pages in the session (an action opens the gate at once). */
export const BAR_AFTER_DETAILS = 2;
export const DETAIL_VIEWS_KEY = "mdp-gate-details";
/** Set once the join bar has been counted as shown in this session. */
export const PROMPT_COUNTED_KEY = "mdp-gate-prompt-counted";
/** Event, venue, community, organizer, artist and outing pages (not the "new" forms). Also used by THEME_SCRIPT. */
export const DETAIL_PATH = /^\/(events|venues|communities|organizers|artists|outings)\/(?!new(?:\/|$))[^/]+\/?$/;
/** Records a detail page view this session; returns how many distinct detail pages were opened. */
export function countDetailView(path: string, store: Store | null): number {
  if (!DETAIL_PATH.test(path)) return countView("", store, DETAIL_VIEWS_KEY, false);
  return countView(path, store, DETAIL_VIEWS_KEY);
}
/** Counts distinct page paths viewed this session; returns the new count. */
export function countView(path: string, store: Store | null, key = VIEWS_KEY, add = true): number {
  if (!store) return 0;
  let seen: string[] = [];
  try {
    seen = JSON.parse(store.getItem(key) ?? "[]");
    if (!Array.isArray(seen)) seen = [];
  } catch {
    seen = [];
  }
  if (!add) return seen.length;
  if (!seen.includes(path)) seen = [...seen, path].slice(-50);
  try {
    store.setItem(key, JSON.stringify(seen));
  } catch {
    /* ignore */
  }
  return seen.length;
}
