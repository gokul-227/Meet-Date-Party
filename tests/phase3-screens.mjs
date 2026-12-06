// Phase 3 visual sweep: screenshots key pages at 4 widths x 2 themes and asserts no horizontal overflow.
// Usage: dev server on BASE (default http://127.0.0.1:3100), then `node tests/phase3-screens.mjs`.
import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const OUT = ".screenshots/phase3";
const widths = [1440, 768, 390, 320];
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});
const probe = await browser.newPage();
await probe.goto(BASE + "/events", { waitUntil: "networkidle" }).catch(() => {});
const ev = await probe.evaluate(() =>
  [...document.querySelectorAll('a[href^="/events/"]')].map((a) => a.getAttribute("href")).find((h) => /^\/events\/[^/]+$/.test(h) && !/\/(new|tickets|calendar|favorites)$/.test(h)),
);
await probe.close();
const pages = [["home", "/"], ["discover", "/discover"], ["events", "/events"], ["event", ev], ["ttd", "/things-to-do/barcelona-es"], ["about", "/about"], ["login", "/login"]].filter(([, p]) => p);
const fails = [];
for (const scheme of ["light", "dark"])
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 800 ? 844 : 900 }, colorScheme: scheme, isMobile: w < 800, hasTouch: w < 800 });
    const page = await ctx.newPage();
    for (const [name, path] of pages) {
      await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const sw = document.documentElement.scrollWidth;
        const off = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width && r.right > vw + 1 && s.position !== "fixed" && !e.closest("[style*='overflow'], .ev-tabs, .ev-pills, .nl-genres, .mdp-chips, [role=tablist]"); }).slice(0, 3).map((e) => e.className && String(e.className).slice(0, 40));
        const h1 = document.querySelectorAll("h1").length;
        const q = (s) => document.querySelector(s)?.getBoundingClientRect();
        const a = q(".mdp-search-toggle"), b = q(".mdp-compose-shortcut");
        const overlap = a && b && a.width && b.width && a.right > b.left && b.right > a.left;
        return { vw, sw, off, h1, title: document.title, overlap };
      });
      const tag = `${name}-${w}-${scheme}`;
      await page.screenshot({ path: `${OUT}/${tag}.png` });
      const bad = m.sw > m.vw || m.overlap;
      if (bad) fails.push({ tag, ...m });
      console.log(bad ? "FAIL" : "ok  ", tag, `sw=${m.sw}/${m.vw} h1=${m.h1}`, m.overlap ? "OVERLAP" : "", JSON.stringify(m.title));
    }
    await ctx.close();
  }
await browser.close();
if (fails.length) { console.log(JSON.stringify(fails, null, 1)); process.exit(1); }
