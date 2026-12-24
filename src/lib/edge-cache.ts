// Edge (Cloudflare) caching policy for HTML. Anonymous GETs of public pages may be cached at the edge for 60s and
// served stale for 10 min while revalidating; anything carrying a session cookie, an RSC/router request or a private
// path is never shared. Cloudflare ignores `Vary: Cookie` for HTML, so the zone's cache rule must also bypass when
// a session cookie is present; this header is the origin's half of that contract.
export const PUBLIC_HTML_CACHE = "public, s-maxage=60, stale-while-revalidate=600";
export const PRIVATE_NO_STORE = "private, no-cache, no-store, max-age=0, must-revalidate";
/** Cookies that mean "this response may be personalised" (app session, dating session, saved city: the server
 * renders /events for the visitor's city). */
export const SESSION_COOKIES = ["fo_session", "sid", "mdp_city"] as const;

const PUBLIC_HEADS = new Set([
  "events", "venues", "nightlife", "communities", "organizers", "artists", "cities", "discover", "things-to-do", "ideas",
]);
const STATIC_PUBLIC = new Set(["/", "/about", "/terms", "/privacy", "/impressum", "/contact", "/help", "/support", "/community-guidelines", "/cookies", "/accessibility"]);
const PRIVATE_LEAVES = new Set(["new", "manage", "edit", "check-in", "dashboard", "tickets", "calendar", "favorites"]);

export function isPublicCacheablePath(pathname: string): boolean {
  if (STATIC_PUBLIC.has(pathname)) return true;
  const segs = pathname.split("/").filter(Boolean);
  if (!segs.length || segs.length > 3 || !PUBLIC_HEADS.has(segs[0])) return false;
  return !segs.some((s) => PRIVATE_LEAVES.has(s));
}

export type CacheInput = {
  method: string;
  pathname: string;
  hasSessionCookie: boolean;
  /** Next client-router requests (RSC payloads, prefetches) are keyed by headers Cloudflare does not vary on. */
  isRouterRequest: boolean;
  isAdminHost: boolean;
};

/** Cache-Control to force on the response, or null to leave Next's default (private, no-store) alone. */
export function edgeCacheControl(i: CacheInput): string | null {
  if (i.method !== "GET" && i.method !== "HEAD") return null;
  if (i.isAdminHost || i.isRouterRequest) return null;
  if (i.hasSessionCookie) return null;
  return isPublicCacheablePath(i.pathname) ? PUBLIC_HTML_CACHE : null;
}
