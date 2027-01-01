// Next 16 Proxy (formerly Middleware). Host-based admin routing for PART 9: requests to the admin host
// (ADMIN_HOST, default admin.meet-date-party.com) are rewritten into /admin/*, and only admin, API, login,
// Next assets, media and static files are served there. The public host is passed through untouched.
// Authorization is NOT done here: every admin page and admin-v2 API checks the session role server-side.
import { NextResponse, type NextRequest } from "next/server";
import { adminHostDecision, hostOnly, statusPageRoute, DEFAULT_ADMIN_HOST } from "@/lib/discovery/admin-host";
import { edgeCacheControl, isPublicCacheablePath, SESSION_COOKIES } from "@/lib/edge-cache";

const publicLanding = new Set(["/pricing", "/creators", "/dating", "/go-together", "/safety", "/robots.txt", "/sitemap.xml"]);

export function proxy(request: NextRequest) {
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
    return withCacheControl(request, NextResponse.next(), hostOnly(host) === hostOnly(adminHost));
  }
  if (decision.kind === "hidden") {
    // Public host: the admin console does not exist here. Render the normal 404 page (unmatched route).
    const url = request.nextUrl.clone();
    url.pathname = "/_hidden/not-found/x/y/z/w";
    url.search = "";
    return NextResponse.rewrite(url);
  }
  if (decision.kind === "notFound")
    return request.nextUrl.pathname.startsWith("/api/")
      ? NextResponse.json({ error: "Endpoint not found." }, { status: 404 })
      : new NextResponse("Not found", { status: 404 });
  if (decision.kind === "redirect")
    return NextResponse.redirect((process.env.APP_URL || "https://meet-date-party.com").replace(/\/+$/, "") + decision.pathname + request.nextUrl.search, 307);
  const url = request.nextUrl.clone();
  url.pathname = decision.pathname;
  const res = NextResponse.rewrite(url);
  res.headers.set("x-robots-tag", "noindex, nofollow");
  return withCacheControl(request, res, true);
}

/** Anonymous public HTML may be cached by Cloudflare; signed-in and staff pages are private, no-store (lib/edge-cache.ts). */
function withCacheControl(request: NextRequest, res: NextResponse, isAdminHost: boolean) {
  const cc = edgeCacheControl({
    method: request.method,
    pathname: request.nextUrl.pathname,
    hasSessionCookie: SESSION_COOKIES.some((c) => request.cookies.has(c)),
    isRouterRequest: request.headers.has("rsc") || request.headers.has("next-router-prefetch") || request.nextUrl.searchParams.has("_rsc"),
    isAdminHost,
  });
  if (cc) res.headers.set("cache-control", cc);
  return res;
}

export const config = {
  // Skip Next build assets and image optimizer; everything else is evaluated (cheap, no I/O).
  matcher: ["/((?!_next/static|_next/image).*)"],
};
