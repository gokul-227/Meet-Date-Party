// F078: no Content-Security-Policy violation (enforced or Report-Only) on public pages signed out, or on member
// pages signed in, and Next's scripts carry the nonce of the page's own policy.
import { expect, test, type Page } from "@playwright/test";
import { codeLogin } from "./code-login";

const PUBLIC = ["/", "/events", "/cities", "/things-to-do", "/ideas", "/venues", "/nightlife", "/communities", "/privacy", "/about", "/contact", "/login", "/dating", "/pricing"];
const MEMBER = ["/home", "/events", "/things-to-do", "/privacy", "/settings", "/saved", "/dating"];

async function watch(page: Page) {
  const seen: string[] = [];
  page.on("console", (m) => {
    if (/content security policy|refused to (execute|load)/i.test(m.text())) seen.push(`${page.url()}: ${m.text()}`);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(`${e.disposition} ${e.effectiveDirective} ${e.blockedURI}`);
    });
  });
  return seen;
}

async function visit(page: Page, path: string, seen: string[]) {
  const res = await page.goto(path);
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  const policy = res!.headers()["content-security-policy-report-only"] ?? res!.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce, path).toBeTruthy();
  // Every executable script in the page is Next's (nonced), ours (hashed theme script) or external from 'self'.
  const unnonced = await page.evaluate(
    () => [...document.scripts].filter((s) => !s.src && !s.nonce && (!s.type || s.type === "text/javascript" || s.type === "module")).length,
  );
  expect(unnonced, path).toBeLessThanOrEqual(1); // the theme script
  const events = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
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

test("member pages signed in: nonce policy enforced, no CSP violations", async ({ browser }) => {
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
