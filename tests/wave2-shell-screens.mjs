// Wave 2 shell sweep: signed-in shell (bottom bar, bell, menu, /settings Appearance) at 390/320/1440, light and dark.
// Needs the dev server on 3100 and DATABASE_URL; creates a 1-hour session for the first ordinary user and deletes it after.
import { chromium } from "@playwright/test";
import pg from "pg";
import { createHash, randomBytes } from "node:crypto";
const BASE = "http://127.0.0.1:3100", OUT = process.cwd() + "/.screenshots/wave2-shell";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL.replace(/\?.*$/, "") });
await db.connect();
const u = (await db.query(`SELECT id FROM "User" WHERE NOT suspended AND "ageConfirmedAt" IS NOT NULL AND role<>'ADMIN' ORDER BY "createdAt" LIMIT 1`)).rows[0];
const tok = randomBytes(32).toString("hex"), sid = "shot_" + tok.slice(0, 20);
await db.query(`INSERT INTO "Session"(id,"tokenHash","userId","expiresAt","updatedAt") VALUES($1,$2,$3,now()+interval '1 hour',now())`, [sid, createHash("sha256").update(tok).digest("hex"), u.id]);
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});
const report = [];
try {
  for (const scheme of ["light", "dark"])
    for (const w of [390, 320, 1440]) {
      const mobile = w < 800;
      const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, colorScheme: scheme, isMobile: mobile, hasTouch: mobile });
      await ctx.addCookies([{ name: "fo_session", value: tok, url: BASE }]);
      const page = await ctx.newPage();
      for (const [name, path] of [["home", "/home"], ["events", "/events"], ["messages", "/messages"], ["settings", "/settings"]]) {
        await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 90000 }).catch(() => {});
        await page.waitForTimeout(600);
        if (name === "settings") await page.locator("#appearance").scrollIntoViewIfNeeded().catch(() => {});
        const probe = () => page.evaluate(() => {
          const nav = document.querySelector(".mdp-bottom-nav");
          const vis = nav && getComputedStyle(nav).display !== "none";
          const items = vis ? [...nav.querySelectorAll("a,button")].map((e) => { const r = e.getBoundingClientRect(); return { l: e.getAttribute("aria-label"), w: Math.round(r.width), h: Math.round(r.height), cur: e.getAttribute("aria-current") }; }) : [];
          const bell = document.querySelector(".mdp-bell"); const br = bell?.getBoundingClientRect();
          return { sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, items, bell: br ? [Math.round(br.width), Math.round(br.height), getComputedStyle(bell).display] : null, tabs: [...document.querySelectorAll(".mdp-tabs a")].map((a) => a.getAttribute("aria-label")) };
        });
        let m;
        for (let i = 0; i < 3 && !m; i++) m = await probe().catch(async () => (await page.waitForLoadState("networkidle").catch(() => {}), undefined));
        report.push({ url: page.url().replace(BASE, ""), tag: `${name}-${w}-${scheme}`, ...m });
        await page.screenshot({ path: `${OUT}/${name}-${w}-${scheme}.png` });
      }
      if (mobile) {
        await page.goto(BASE + "/home", { waitUntil: "networkidle" }).catch(() => {});
        await page.getByRole("button", { name: "Menu" }).last().click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/menu-${w}-${scheme}.png` });
      }
      await ctx.close();
    }
} finally {
  await browser.close();
  await db.query(`DELETE FROM "Session" WHERE id=$1`, [sid]);
  await db.end();
}
console.log(JSON.stringify(report, null, 0).replaceAll('},{', '},\n{'));
