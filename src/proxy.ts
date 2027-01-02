// Next 16 Proxy (formerly Middleware). Host-based admin routing for PART 9: requests to the admin host
// (ADMIN_HOST, default admin.meet-date-party.com) are rewritten into /admin/*, and only admin, API, login,
// Next assets, media and static files are served there. The public host is passed through untouched.
// Authorization is NOT done here: every admin page and admin-v2 API checks the session role server-side.
import { NextResponse, type NextRequest } from "next/server";
import { adminHostDecision, hostOnly, statusPageRoute, DEFAULT_ADMIN_HOST } from "@/lib/discovery/admin-host";
import { createHash } from "node:crypto";
import { edgeCacheControl, isPublicCacheablePath, PUBLIC_HTML_CACHE, SESSION_COOKIES } from "@/lib/edge-cache";
import { crawlGroup, crawlWait, PICTURE_COST } from "@/lib/crawlers";
import { newNonce, noncePagePolicy } from "@/lib/csp";
import { THEME_SCRIPT } from "@/components/ui/theme-script";

const publicLanding = new Set(["/pricing", "/creators", "/dating", "/go-together", "/safety", "/robots.txt", "/sitemap.xml"]);

/** Pages and share pictures only: robots.txt, sitemaps, files and the API are cheap or have their own limits. */
function crawlLimited(request: NextRequest): NextResponse | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const path = request.nextUrl.pathname;
  const picture = path.startsWith("/og/");
  if (!picture && (/^\/(api|covers|indexnow-key|sitemaps|embed)(\/|$)/.test(path) || /\.[a-z0-9]+$/i.test(path))) return null;
  if (request.cookies.has("sid") || request.cookies.has("fo_session")) return null;
  const group = crawlGroup(request.headers);
  const wait = group ? crawlWait(group, picture ? PICTURE_COST : 1) : 0;
  if (!wait) return null;
  return new NextResponse("Too many pages at once. Please come back later.\n", {
    status: 429,
    headers: { "retry-after": String(wait), "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" },
  });
}

export function proxy(request: NextRequest) {
  const limited = crawlLimited(request);
  if (limited) return limited;
  const response = route(request);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const path = request.nextUrl.pathname;
  // Unknown top-level slugs include creator profiles. Default to private.
  const allowed = publicLanding.has(path) || path.startsWith("/sitemaps/") || path.startsWith("/things-to-do/") ||
    (isPublicCacheablePath(path) && path !== "/discover/search");
  if (!allowed || hostOnly(host) === hostOnly(process.env.ADMIN_HOST || DEFAULT_ADMIN_HOST) ||
      request.cookies.has("sid") || request.cookies.has("fo_session"))
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

function route(request: NextRequest) {
  // Passwords were removed: old recovery links go to the code sign-in.
  if (request.nextUrl.pathname === "/forgot-password" || request.nextUrl.pathname === "/reset-password") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url, 301);
  }
  const adminHost = process.env.ADMIN_HOST || DEFAULT_ADMIN_HOST;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  // One host for search engines: www.meet-date-party.com → apex, path and query kept (SEO duplicate hosts).
  if (hostOnly(host)?.startsWith("www.")) {
    const apex = (process.env.APP_URL || "https://meet-date-party.com").replace(/\/+$/, "");
    return NextResponse.redirect(apex + request.nextUrl.pathname + request.nextUrl.search, 301);
  }
  if (hostOnly(host) === hostOnly(adminHost)) {
    const status = statusPageRoute(request.nextUrl.pathname);
    if (status === "redirect") {
      const url = request.nextUrl.clone();
      url.pathname = "/status/mdp";
      return NextResponse.redirect(url, 302);
    }
    if (status === "proxy" && request.method === "GET") {
      const upstream = (process.env.STATUS_PAGE_UPSTREAM || "http://uptime-kuma:3001").replace(/\/+$/, "");
      return NextResponse.rewrite(new URL(request.nextUrl.pathname + request.nextUrl.search, upstream));
    }
  }
  const decision = adminHostDecision(host, request.nextUrl.pathname, adminHost);
  if (decision.kind === "next") {
    if (request.nextUrl.pathname === "/robots.txt" && hostOnly(host) === hostOnly(adminHost))
      return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
    return withPagePolicy(request, hostOnly(host) === hostOnly(adminHost), (init) => NextResponse.next(init));
  }
  if (decision.kind === "hidden") {
    // Public host: the admin console does not exist here. Render the normal 404 page (unmatched route).
    const url = request.nextUrl.clone();
    url.pathname = "/_hidden/not-found/x/y/z/w";
    url.search = "";
    return withPagePolicy(request, false, (init) => NextResponse.rewrite(url, init));
  }
  if (decision.kind === "notFound")
    return request.nextUrl.pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Endpoint not found." }, { status: 404 })
      : new NextResponse("Not found", { status: 404 });
  if (decision.kind === "redirect")
    return NextResponse.redirect((process.env.APP_URL || "https://meet-date-party.com").replace(/\/+$/, "") + decision.pathname + request.nextUrl.search, 307);
  const url = request.nextUrl.clone();
  url.pathname = decision.pathname;
  const res = withPagePolicy(request, true, (init) => NextResponse.rewrite(url, init));
  res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}

const THEME_HASH = createHash("sha256").update(THEME_SCRIPT).digest("base64");
const DEV = process.env.NODE_ENV !== "production";

/**
 * Cache-Control and Content-Security-Policy of a page (lib/edge-cache.ts, lib/csp.ts). Anonymous public HTML may
 * be cached by Cloudflare and keeps the shared policy, with the nonce policy as Report-Only; every other page is
 * private, no-store and gets the nonce policy enforced. Next reads the nonce from the request's CSP header and puts
 * it on its scripts. Non-GET requests and asset paths pass through untouched.
 */
function withPagePolicy(request: NextRequest, isAdminHost: boolean, make: (init?: { request: { headers: Headers } }) => NextResponse) {
  const cc = edgeCacheControl({
    method: request.method,
    pathname: request.nextUrl.pathname,
    hasSessionCookie: SESSION_COOKIES.some((c) => request.cookies.has(c)),
    isRouterRequest: request.headers.has("rsc") || request.headers.has("next-router-prefetch") || request.nextUrl.searchParams.has("_rsc"),
    isAdminHost,
  });
  if (!cc) return make();
  const policy = noncePagePolicy(newNonce(), [THEME_HASH], DEV);
  const header = cc === PUBLIC_HTML_CACHE ? "content-security-policy-report-only" : "content-security-policy";
  const headers = new Headers(request.headers);
  headers.delete("content-security-policy");
  headers.delete("content-security-policy-report-only");
  headers.set(header, policy);
  const res = make({ request: { headers } });
  res.headers.set("cache-control", cc);
  res.headers.set(header, policy);
  return res;
}

export const config = {
  // Skip Next build assets and image optimizer; everything else is evaluated (cheap, no I/O).
  matcher: ["/((?!_next/static|_next/image).*)"],
};
