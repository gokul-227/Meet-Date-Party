// Product analytics in the browser (docs/analytics/EVENTS.md): interaction events only, sent to our own API.
// No SDK, no cookies, no ids, no typed text. Do Not Track or Global Privacy Control switches everything off.
// First-touch utm_* labels are kept in sessionStorage (never a cookie) and sent once, with the request that
// completes sign-up. Invite codes are not touched here: they keep their own flow (docs/GROWTH.md).
import { ANONYMOUS_EVENTS, ATTRIBUTION_KEYS, CLIENT_EVENTS, allowedProperties, token, type ClientEvent } from "./taxonomy";

const ATTRIBUTION = "mdp.attribution";

export function optedOut(nav: Navigator | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  if (!nav) return true;
  const gpc = (nav as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  return gpc || nav.doNotTrack === "1";
}

/** Fire-and-forget; never throws. Signed-in-only events are sent only when `signedIn`. */
export function track(name: ClientEvent, props: Record<string, unknown> = {}, signedIn = false): void {
  if (optedOut() || !(CLIENT_EVENTS as readonly string[]).includes(name)) return;
  const anonymous = !signedIn;
  if (anonymous && !ANONYMOUS_EVENTS.includes(name)) return;
  try {
    void fetch(`/api/analytics/${anonymous ? "visit" : "events"}`, {
      method: "POST", keepalive: true, referrerPolicy: "no-referrer",
      credentials: anonymous ? "omit" : "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, props: allowedProperties(name, props) }),
    }).catch(() => undefined);
  } catch { /* analytics never breaks the page */ }
}

/** Whether trackOnce already sent this key in this tab session (true when storage is blocked, so nothing is sent). */
export function tracked(key: string): boolean {
  try {
    return !!sessionStorage.getItem(`mdp.tracked.${key}`);
  } catch {
    return true;
  }
}

/** Once per tab session for a key (a screen, a step): keeps volume small and inside the free tier. */
export function trackOnce(key: string, name: ClientEvent, props: Record<string, unknown> = {}, signedIn = false): void {
  try {
    const flag = `mdp.tracked.${key}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
  } catch { return; }
  track(name, props, signedIn);
}

/** What VisitBeacon sends for a page view. The member-only feature_used goes out only once /api/me names a member. */
export async function trackVisit(pathname: string, referrer: string, host: string): Promise<void> {
  if (pathname.startsWith("/admin")) return;
  captureAttribution();
  trackOnce("landing", "landing_viewed", { page: pageCategory(pathname), referrer: referrerType(referrer, host) });
  const feature = featureFor(pathname);
  if (!feature || tracked(`feature.${feature}`) || optedOut()) return;
  try {
    const r = await fetch("/api/me");
    if (r.ok && (await r.json())) trackOnce(`feature.${feature}`, "feature_used", { feature }, true);
  } catch { /* analytics never breaks the page */ }
}

export function captureAttribution(search: string = typeof location === "undefined" ? "" : location.search): void {
  if (optedOut()) return;
  try {
    if (sessionStorage.getItem(ATTRIBUTION)) return; // first touch wins
    const params = new URLSearchParams(search);
    const kept = new URLSearchParams();
    for (const key of ATTRIBUTION_KEYS) {
      const value = token(params.get(key));
      if (value) kept.set(key, value);
    }
    if ([...kept.keys()].length) sessionStorage.setItem(ATTRIBUTION, kept.toString());
  } catch { /* storage blocked: no attribution */ }
}

export function attributionHeaders(): Record<string, string> {
  if (optedOut()) return {};
  try {
    const value = sessionStorage.getItem(ATTRIBUTION);
    return value ? { "X-MDP-Attribution": value } : {};
  } catch { return {}; }
}

export function clearAttribution(): void {
  try { sessionStorage.removeItem(ATTRIBUTION); } catch { /* ignore */ }
}

export function pageCategory(path: string): string {
  const first = path.split("/").filter(Boolean)[0] ?? "";
  if (!first) return "home";
  const map: Record<string, string> = {
    events: "events", ideas: "ideas", communities: "communities", outings: "outings", join: "join",
    privacy: "legal", terms: "legal", cookies: "legal", imprint: "legal", impressum: "legal", guidelines: "legal",
    city: "city", cities: "city", "things-to-do": "city",
  };
  return map[first] ?? "other";
}

export function referrerType(referrer: string, host: string): string {
  if (!referrer) return "direct";
  let from: URL;
  try { from = new URL(referrer); } catch { return "other"; }
  if (from.host === host) return "internal";
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex)\./.test(from.hostname)) return "search";
  if (/(^|\.)(instagram|facebook|tiktok|linkedin|twitter|x|reddit|whatsapp|youtube|threads)\./.test(from.hostname + ".")) return "social";
  return "other";
}

/** Signed-in screen -> feature (closed vocabulary). Dating is counted only as "dating opened", nothing more. */
export function featureFor(path: string): string | null {
  const first = path.split("/").filter(Boolean)[0] ?? "";
  const map: Record<string, string> = {
    home: "home", events: "events", outings: "outings", "go-together": "outings", communities: "communities",
    messages: "messages", chats: "messages", dating: "dating", ideas: "ideas", saved: "saved", invite: "invite",
    settings: "settings", creator: "creator", notifications: "notifications", search: "search",
  };
  return map[first] ?? null;
}
