// Edge (Cloudflare) caching policy for HTML. Anonymous GETs of public pages may be cached at the edge for 60s and
// served stale for 10 min while revalidating; anything carrying a session cookie, an RSC/router request or a private
// path is private, no-store. Pages cannot set cookies (only actions and route handlers can), so a shared page never
// carries Set-Cookie. Cloudflare ignores `Vary: Cookie` for HTML, so the zone's cache rule must also bypass when
// a session cookie is present; this header is the origin's half of that contract.
export const PUBLIC_HTML_CACHE = "public, s-maxage=60, stale-while-revalidate=600";
export const PRIVATE_NO_STORE = "private, no-cache, no-store, max-age=0, must-revalidate";
/** Cookies that mean "this response may be personalised" (app session, dating session, saved city: the server
 * renders /events for the visitor's city). */
export const SESSION_COOKIES = ["fo_session", "sid", "mdp_city"] as const;

const PUBLIC_HEADS = new Set([
  "events", "venues", "nightlife", "communities", "organizers", "artists", "cities", "discover", "things-to-do", "ideas",
]);
const LOCAL_GUIDES = new Set(["fr/sortir", "de/veranstaltungen", "es/que-hacer"]);
const STATIC_PUBLIC = new Set(["/", "/about", "/safety", "/terms", "/privacy", "/impressum", "/contact", "/help", "/support", "/community-guidelines", "/cookies", "/accessibility"]);
const PRIVATE_LEAVES = new Set(["new", "import", "manage", "edit", "check-in", "dashboard", "tickets", "calendar", "favorites"]);

export function isPublicCacheablePath(pathname: string): boolean {
  if (STATIC_PUBLIC.has(pathname)) return true;
  let segs = pathname.split("/").filter(Boolean);
  // City guides in the language of the city: /fr/sortir/<city>/<topic> follows the same rule as /things-to-do.
  if (LOCAL_GUIDES.has(segs.slice(0, 2).join("/"))) segs = ["things-to-do", ...segs.slice(2)];
  if (!segs.length || segs.length > 3 || !PUBLIC_HEADS.has(segs[0])) return false;
  return !segs.some((s) => PRIVATE_LEAVES.has(s));
}

// Public, but never shared at the edge: their HTML depends on request headers Cloudflare does not key the cache on.
// "/" picks "this week in <city>" from the visitor-location headers (components/onboarding/landing-live.tsx), and the
// /cities and /communities indexes do the same (lib/hubs/viewer-server.ts resolveKnownVisitorCity).
const VARIES_BY_LOCATION = new Set(["/", "/cities", "/communities"]);

/** Public page whose anonymous HTML is the same for every visitor, so the edge may share it. */
export function isEdgeCacheablePath(pathname: string): boolean {
  return isPublicCacheablePath(pathname) && !VARIES_BY_LOCATION.has(pathname);
}

export type CacheInput = {
  method: string;
  pathname: string;
  hasSessionCookie: boolean;
  /** Next client-router requests (RSC payloads, prefetches) are keyed by headers Cloudflare does not vary on. */
  isRouterRequest: boolean;
  isAdminHost: boolean;
};

/** API answers, images and files set their own Cache-Control (e.g. /covers is immutable); the proxy leaves them be. */
function isAssetPath(pathname: string): boolean {
  // embed: the city widget sets its own cache and frame policy (app/embed/[city]/route.ts).
  return /^\/(api|covers|og|_next|indexnow-key|sitemaps|embed)(\/|$)/.test(pathname) || /\.[a-z0-9]+$/i.test(pathname);
}

/**
 * Cache-Control to force on a page response, or null for non-GET requests and asset paths (their route sets its own).
 * Only anonymous HTML of the public allowlist is shareable; every other page (signed in, staff, sign-in, dating, any
 * path not listed) is private, no-store, even one Next would mark static (it would send s-maxage of a year).
 */
export function edgeCacheControl(i: CacheInput): string | null {
  if (i.method !== "GET" && i.method !== "HEAD") return null;
  if (isAssetPath(i.pathname)) return null;
  if (i.hasSessionCookie || i.isAdminHost || i.isRouterRequest) return PRIVATE_NO_STORE;
  return isEdgeCacheablePath(i.pathname) ? PUBLIC_HTML_CACHE : PRIVATE_NO_STORE;
}
