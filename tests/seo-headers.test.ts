import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "../src/proxy";

function check(path: string, host = "meet-date-party.com", cookie = "") {
  return proxy(new NextRequest("https://" + host + path, { headers: { host, cookie } }));
}
it.each(["/messages", "/admin", "/api/docs", "/profile", "/sample-creator", "/events/new", "/dating/messages", "/outings/example"])("excludes %s", path => {
  expect(check(path).headers.get("x-robots-tag")).toContain("noindex");
});
it.each(["/", "/robots.txt", "/status", "/api/admin", "/events/example"])("excludes every admin response for %s", path => {
  expect(check(path, "admin.meet-date-party.com").headers.get("x-robots-tag")).toContain("noindex");
});
it("distinguishes anonymous discovery from member responses", () => {
  expect(check("/events").headers.has("x-robots-tag")).toBe(false);
  expect(check("/events", undefined, "sid=example").headers.get("x-robots-tag")).toContain("noindex");
  expect(check("/forgot-password").status).toBe(301);
});

// F064: the proxy is the origin's half of the edge cache contract (lib/edge-cache.ts, ops/cloudflare/cache-rules.json).
it.each(["/events", "/events/example", "/cities/berlin-de", "/things-to-do/berlin-de", "/venues/example", "/ideas", "/privacy"])(
  "lets Cloudflare share anonymous %s briefly, without a cookie",
  (path) => {
    const res = check(path);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=60, stale-while-revalidate=600");
    expect(res.headers.get("set-cookie")).toBeNull();
  },
);
it.each(["fo_session=example", "sid=example", "mdp_city=berlin-de", "theme=dark; fo_session=example"])(
  "never makes signed-in HTML public (cookie %s)",
  (cookie) => {
    for (const path of ["/", "/events", "/events/example", "/cities/berlin-de", "/things-to-do/berlin-de", "/ideas", "/privacy", "/home", "/dating/discover"]) {
      const cc = check(path, undefined, cookie).headers.get("cache-control") ?? "";
      expect(cc, path).toContain("no-store");
      expect(cc, path).not.toContain("public");
    }
  },
);
it.each(["/", "/cities", "/communities", "/login", "/dating/discover", "/home", "/pricing"])("keeps anonymous %s out of the shared cache", (path) => {
  expect(check(path).headers.get("cache-control")).toContain("no-store");
});
it.each(["/", "/events", "/admin"])("keeps every admin host page private (%s)", (path) => {
  expect(check(path, "admin.meet-date-party.com").headers.get("cache-control")).toContain("no-store");
});

it("uses the built brand image in place of listing photos", async () => {
  const { pageMeta } = await import("@/lib/seo");
  const meta = pageMeta("Events", "Upcoming events", "/events", "/photo.jpg", "website", "/og/event/example");
  expect(meta.openGraph?.images).toEqual([expect.objectContaining({ url: "/og/brand" })]);
  expect(meta.twitter?.images).toEqual(["/og/brand"]);
});
