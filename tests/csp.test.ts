// F078: pages rendered for one request enforce a nonce policy without 'unsafe-inline' scripts; edge-cached pages
// keep the shared policy and carry the nonce policy as Report-Only (see src/lib/csp.ts).
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../src/proxy";
import { THEME_SCRIPT } from "@/components/ui/theme-script";
import { noncePagePolicy, sharedPagePolicy } from "@/lib/csp";

const get = (path: string, cookie = "", host = "meet-date-party.com") =>
  proxy(new NextRequest("https://" + host + path, { headers: { host, cookie } }));
const scriptSrc = (policy: string | null) => policy?.split(";").find((d) => d.trim().startsWith("script-src"))?.trim() ?? "";
const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? "")?.[1];
const themeHash = createHash("sha256").update(THEME_SCRIPT).digest("base64");

describe("page Content-Security-Policy", () => {
  it.each([
    ["/events", "fo_session=x"],
    ["/home", "fo_session=x"],
    ["/dating/discover", ""],
    ["/login", ""],
    ["/", ""],
  ])("enforces a fresh nonce and no inline scripts on %s (%s)", (path, cookie) => {
    const a = get(path, cookie);
    const policy = a.headers.get("content-security-policy");
    expect(scriptSrc(policy)).not.toContain("'unsafe-inline'");
    expect(scriptSrc(policy)).toContain(`'sha256-${themeHash}'`);
    const nonce = nonceOf(policy);
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    // Next reads the nonce from the forwarded request header and puts it on its scripts.
    expect(a.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
    expect(nonceOf(get(path, cookie).headers.get("content-security-policy"))).not.toBe(nonce);
  });

  it.each(["/events", "/events/example", "/things-to-do/berlin-de", "/privacy"])("keeps the shared policy on edge-cached %s and reports against the nonce policy", (path) => {
    const res = get(path);
    expect(res.headers.get("cache-control")).toContain("public");
    expect(res.headers.has("content-security-policy")).toBe(false); // next.config.ts: sharedPagePolicy
    const report = res.headers.get("content-security-policy-report-only");
    expect(scriptSrc(report)).not.toContain("'unsafe-inline'");
    expect(nonceOf(report)).toBeTruthy();
    expect(res.headers.get("x-middleware-request-content-security-policy-report-only")).toBe(report);
  });

  it("leaves API answers and files alone", () => {
    for (const p of ["/api/events", "/covers/city/1.webp", "/robots.txt"]) {
      const res = get(p, "fo_session=x");
      expect(res.headers.has("content-security-policy"), p).toBe(false);
      expect(res.headers.has("content-security-policy-report-only"), p).toBe(false);
    }
  });

  it("differs from the shared policy only in how scripts are allowed", () => {
    const strict = noncePagePolicy("abc", ["h"], false);
    const shared = sharedPagePolicy(false);
    expect(strict.replace(/script-src [^;]+;/, "")).toBe(shared.replace(/script-src [^;]+;/, ""));
    expect(scriptSrc(shared)).toContain("'unsafe-inline'");
    expect(scriptSrc(strict)).not.toContain("unsafe-eval");
    expect(scriptSrc(noncePagePolicy("abc", [], true))).toContain("'unsafe-eval'");
  });
});
