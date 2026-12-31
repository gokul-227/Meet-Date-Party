// Every public page a visitor or search engine lands on: one heading, its own canonical address and share image,
// a way to join in the first screen, and no jumping or sideways scrolling.
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/events", "/cities", "/discover", "/venues", "/nightlife", "/communities", "/go-together", "/dating", "/creators", "/organizers", "/artists", "/videos", "/ideas", "/things-to-do", "/pricing", "/about", "/safety", "/contact", "/login", "/register"];

for (const width of [1440, 390])
  test(`public pages at ${width}px`, async ({ browser }) => {
    test.setTimeout(480_000);
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    await context.route(/cloudflareinsights/, (r) => r.abort());
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      // Bounded: a page that keeps a connection open must not eat the whole test budget.
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      await expect(page.locator("h1"), path).toHaveCount(1);
      // Directory pages with no entries yet are noindex on purpose (thin content): no canonical or share card.
      const robots = page.locator('meta[name="robots"]');
      const noindex = (await robots.count()) > 0 && ((await robots.first().getAttribute("content")) ?? "").includes("noindex");
      if (!noindex) {
        expect(await page.locator('link[rel="canonical"]').getAttribute("href"), path).toMatch(path === "/" ? /:\d+\/?$/ : new RegExp(`${path}$`));
        expect(await page.locator('meta[property="og:image"]').first().getAttribute("content"), path).toContain("/og/");
        expect((await page.locator('meta[name="description"]').getAttribute("content"))!.length, path).toBeGreaterThan(50);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
      const join = page.locator(":is(a, button):visible").filter({ hasText: /^(Join free|Email me a sign-in code)$/ }).first();
      await expect(join, path).toBeInViewport();
    }
    await context.close();
  });

test("an unknown address is a 404 that search engines drop", async ({ page }) => {
  const r = await page.goto("/no/such/page/here");
  expect(r!.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
  expect(await page.locator('meta[name="robots"]').first().getAttribute("content")).toContain("noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test("a visitor can read a creator page without JavaScript", async ({ browser, request }) => {
  const creators = (await (await request.get("/api/creators")).json()) as { username: string; name: string }[];
  test.skip(!creators.length, "no creators in this database");
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/" + creators[0].username);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(creators[0].name);
  await context.close();
});
