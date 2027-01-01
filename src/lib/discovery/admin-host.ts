import { CONSOLE_SCREENS } from "@/lib/admin/routes";

// Pure host-routing decision for src/proxy.ts (PART 9: admin.meet-date-party.com). Unit-tested.
export const DEFAULT_ADMIN_HOST = "admin.meet-date-party.com";

export type HostDecision = { kind: "next" } | { kind: "rewrite"; pathname: string } | { kind: "notFound" } | { kind: "hidden" } | { kind: "redirect"; pathname: string };

/** Console screens whose name is also a public section: /events is the console list, /events/<slug> is the public page. */
const PUBLIC_DETAIL = new Set(["events", "venues", "communities", "organizers", "outings"]);

const STATIC_FILE = /\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|txt|xml|json|webmanifest)$/i;

export function hostOnly(host: string | null | undefined) {
  return (host ?? "").toLowerCase().split(",")[0].trim().replace(/:\d+$/, "");
}

/** SEC-008: staff APIs. On any host other than ADMIN_HOST they answer 404 (the server-side role checks stay too). */
const ADMIN_API = /^\/api\/(?:appeals\/review|gate-events\/stats|analytics\/growth|console|admin-v2|admin-sources|admin|dating\/v1\/admin)(?:\/|$)/i;
export const isAdminApi = (pathname: string) => ADMIN_API.test(pathname);

export function adminHostDecision(host: string | null | undefined, pathname: string, adminHost = DEFAULT_ADMIN_HOST): HostDecision {
  if (!adminHost || hostOnly(host) !== hostOnly(adminHost)) {
    // The console is internal: on every other host /admin, /dating/admin and their sub-paths render the ordinary 404 page.
    if (adminHost && /^\/(?:dating\/)?admin(?:\/|$)/i.test(pathname)) return { kind: "hidden" };
    if (adminHost && isAdminApi(pathname)) return { kind: "notFound" };
    return { kind: "next" };
  }
  // "/" and the public post-login default "/home" both open the console.
  if (pathname === "/" || pathname === "" || pathname === "/home") return { kind: "rewrite", pathname: "/admin" };
  const allowedPrefixes = ["/admin", "/api", "/_next", "/login", "/media", "/fonts"];
  // Dating moderation is a console screen now; old links and bookmarks keep working.
  if (/^\/dating\/admin(?:\/|$)/i.test(pathname)) return { kind: "rewrite", pathname: "/admin/dating" };
  if (allowedPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"))) return { kind: "next" };
  if (pathname === "/favicon.ico" || pathname === "/robots.txt") return { kind: "next" };
  if (STATIC_FILE.test(pathname) && !pathname.includes("..")) return { kind: "next" };
  // A console screen without its /admin prefix (e.g. /users -> /admin/users). Every other page belongs to the public
  // site: a listing opened from a console table or a link in the footer goes there instead of ending in a 404.
  const seg = pathname.split("/").filter(Boolean);
  if (seg.length > 0 && seg.length <= 3 && seg.every((s) => /^[a-z0-9_-]+$/i.test(s))) {
    if (CONSOLE_SCREENS.has(seg[0]) && !(seg.length > 1 && PUBLIC_DETAIL.has(seg[0]))) return { kind: "rewrite", pathname: "/admin/" + seg.join("/") };
    return { kind: "redirect", pathname: seg[0] === "site" && seg.length === 1 ? "/" : "/" + seg.join("/") };
  }
  return { kind: "notFound" };
}

/**
 * Public status page on the admin host (owner decision 2026-12-25): /status opens the Uptime Kuma status page "mdp".
 * Only the paths that page loads are proxied, so the Kuma dashboard, login and socket are never reachable.
 * Returns "redirect" for /status, "proxy" for a status-page path, or null for everything else.
 */
const STATUS_PROXY = /^\/(?:status\/mdp|assets\/[\w.-]+|api\/status-page\/(?:heartbeat\/)?mdp(?:\/manifest\.json)?|api\/entry-page|docker-latest-warning\.js)$/;
export function statusPageRoute(pathname: string): "redirect" | "proxy" | null {
  if (pathname === "/status" || pathname === "/status/") return "redirect";
  return STATUS_PROXY.test(pathname) ? "proxy" : null;
}

