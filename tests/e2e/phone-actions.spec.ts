// F092: at 320 px a signed-out visitor sees one main action per public page (Join free, in the top bar and at most
// in the page itself, never in a second fixed bar), at most one create "+", and keyboard focus never hidden under a
// fixed bar.
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/events", "/cities", "/things-to-do", "/ideas", "/communities", "/nightlife", "/venues", "/privacy"];

test("one main action and visible focus at 320 px", async ({ browser }) => {
  test.setTimeout(300_000);
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  await context.route(/cloudflareinsights/, (r) => r.abort());
  const page = await context.newPage();
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(800); // the join bar decides after 600 ms
    // The top bar's Join free is always on screen; no other bar repeats it over the page.
    const joins = await page.locator(":is(a, button):visible").filter({ hasText: /^Join free$/ }).evaluateAll((els) =>
      els.map((e) => {
        let bar: HTMLElement | null = e as HTMLElement;
        while (bar && !["fixed", "sticky"].includes(getComputedStyle(bar).position)) bar = bar.parentElement;
        return bar ? bar.tagName.toLowerCase() : "page";
      }),
    );
    expect(joins.filter((where) => where === "header"), `${path}: Join free in the top bar`).toHaveLength(1);
    expect(joins.filter((where) => where !== "header" && where !== "page"), `${path}: Join free in another fixed bar`).toEqual([]);
    await expect(page.locator(".gate-bar:not(.gate-bar--invite)"), path).toBeHidden();
    const pluses = await page.locator(".mdp-compose-shortcut:visible, .mdp-modulebar__create:visible, .hub-create:visible").count();
    expect(pluses, `${path}: create buttons`).toBeLessThanOrEqual(1);
    const hidden: string[] = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const under = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = r.top + r.height / 2;
        const top = y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
        if (top && (el.contains(top) || top.contains(el))) return null;
        let bar = top as HTMLElement | null;
        while (bar && !["fixed", "sticky"].includes(getComputedStyle(bar).position)) bar = bar.parentElement;
        if (top && !bar) return null;
        if (bar && bar.contains(el)) {
          // Inside the bar itself: hidden only if another part of the bar sits on top of it.
          return top ? `${el.tagName} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" covered inside ${bar.className}` : null;
        }
        return `${el.tagName} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"${bar ? " under " + bar.className : " off screen"}`;
      });
      if (under) hidden.push(under);
    }
    expect(hidden, `${path}: focused elements hidden by a fixed bar`).toEqual([]);
  }
  await context.close();
});
