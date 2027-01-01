// F078: no Content-Security-Policy violation (enforced or Report-Only) on public pages signed out, or on member
// pages signed in, and every page carries a nonce policy (enforced, or Report-Only where the edge may share it).
import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { codeLogin } from "./code-login";

const PUBLIC = [
  "/",
  "/events",
  "/cities",
  "/things-to-do",
  "/ideas",
  "/venues",
  "/nightlife",
  "/communities",
  "/privacy",
  "/about",
  "/contact",
  "/login",
  "/dating",
  "/pricing",
];
const MEMBER = [
  "/home",
  "/events",
  "/things-to-do",
  "/privacy",
  "/settings",
  "/saved",
  "/dating",
];

async function watch(page: Page) {
  const seen: string[] = [];
  page.on("console", (m) => {
    if (/content security policy|refused to (execute|load)/i.test(m.text()))
      seen.push(`${page.url()}: ${m.text()}`);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(
        `${e.disposition} ${e.effectiveDirective} ${e.blockedURI}`,
      );
    });
  });
  return seen;
}

async function visit(page: Page, path: string, seen: string[]) {
  const res = await page.goto(path);
  await page
    .waitForLoadState("networkidle", { timeout: 5_000 })
    .catch(() => {});
  const policy =
    res!.headers()["content-security-policy-report-only"] ??
    res!.headers()["content-security-policy"] ??
    "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce, path).toBeTruthy();
  // Every inline script our server sends carries this page's nonce or is allowed by its hash. Read from the response,
  // not the DOM: scripts added later by an allowed script (dev tooling) are not ours to mark.
  const unmarked = [
    ...(await res!.text()).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi),
  ]
    .filter(
      ([, attrs]) =>
        !/\ssrc=/i.test(attrs) &&
        !/\stype="(?!text\/javascript|module)/i.test(attrs),
    )
    .filter(([, attrs, body]) => {
      if (attrs.includes(`nonce="${nonce}"`)) return false;
      return !policy.includes(
        `'sha256-${createHash("sha256").update(body).digest("base64")}'`,
      );
    })
    .map(([, , body]) => body.slice(0, 80));
  expect(unmarked, path).toEqual([]);
  const events = await page.evaluate(
    () => (window as unknown as { __csp?: string[] }).__csp ?? [],
  );
  expect([...seen, ...events], path).toEqual([]);
}

test("public pages signed out: no CSP violations", async ({ browser }) => {
  test.setTimeout(300_000);
  const context = await browser.newContext();
  await context.route(/cloudflareinsights/, (r) => r.abort());
  const page = await context.newPage();
  const seen = await watch(page);
  for (const path of PUBLIC) await visit(page, path, seen);
  await context.close();
});

test("member pages signed in: nonce policy enforced, no CSP violations", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const context = await browser.newContext();
  await context.route(/cloudflareinsights/, (r) => r.abort());
  const page = await context.newPage();
  await codeLogin(page.request, "alex@followersonly.test");
  const seen = await watch(page);
  for (const path of MEMBER) {
    const res = await page.request.get(path);
    const policy = res.headers()["content-security-policy"] ?? "";
    expect(policy, path).toContain("'nonce-");
    expect(/script-src[^;]*'unsafe-inline'/.test(policy), path).toBe(false);
    await visit(page, path, seen);
  }
  await context.close();
});
