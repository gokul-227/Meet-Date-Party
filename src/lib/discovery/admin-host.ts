// Pure host-routing decision for src/proxy.ts (PART 9: admin.meet-date-party.com). Unit-tested.
export const DEFAULT_ADMIN_HOST = "admin.meet-date-party.com";

export type HostDecision = { kind: "next" } | { kind: "rewrite"; pathname: string } | { kind: "notFound" } | { kind: "hidden" };

const STATIC_FILE = /\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|txt|xml|json|webmanifest)$/i;

export function hostOnly(host: string | null | undefined) {
  return (host ?? "").toLowerCase().split(",")[0].trim().replace(/:\d+$/, "");
}

/** SEC-008: staff APIs. On any host other than ADMIN_HOST they answer 404 (the server-side role checks stay too). */
const ADMIN_API = /^\/api\/(?:console|admin-v2|admin-sources|admin|dating\/v1\/admin)(?:\/|$)/i;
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
  const allowedPrefixes = ["/admin", "/dating/admin", "/api", "/_next", "/login", "/media", "/fonts"];
  if (allowedPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"))) return { kind: "next" };
  if (pathname === "/favicon.ico" || pathname === "/robots.txt") return { kind: "next" };
  if (STATIC_FILE.test(pathname) && !pathname.includes("..")) return { kind: "next" };
  // Any other path on the admin host maps into the admin namespace (e.g. /events -> /admin/events).
  const seg = pathname.split("/").filter(Boolean);
  if (seg.length > 0 && seg.length <= 3 && seg.every((s) => /^[a-z0-9-]+$/i.test(s))) return { kind: "rewrite", pathname: "/admin/" + seg.join("/") };
  return { kind: "notFound" };
}
