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

it("uses the built brand image in place of listing photos", async () => {
  const { pageMeta } = await import("@/lib/seo");
  const meta = pageMeta("Events", "Upcoming events", "/events", "/photo.jpg", "website", "/og/event/example");
  expect(meta.openGraph?.images).toEqual([expect.objectContaining({ url: "/og/brand" })]);
  expect(meta.twitter?.images).toEqual(["/og/brand"]);
});
