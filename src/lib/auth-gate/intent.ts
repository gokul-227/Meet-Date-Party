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
/** Counts distinct page paths viewed this session; returns the new count. */
export function countView(path: string, store: Store | null): number {
  if (!store) return 0;
  let seen: string[] = [];
  try {
    seen = JSON.parse(store.getItem(VIEWS_KEY) ?? "[]");
    if (!Array.isArray(seen)) seen = [];
  } catch {
    seen = [];
  }
  if (!seen.includes(path)) seen = [...seen, path].slice(-50);
  try {
    store.setItem(VIEWS_KEY, JSON.stringify(seen));
  } catch {
    /* ignore */
  }
  return seen.length;
}
