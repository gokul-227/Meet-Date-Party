// Staff console flows that change data, on a desktop and on a phone: bulk suspend with the emailed code, feature flags,
// merging duplicates. Uses its own accounts and records and removes them afterwards.
import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { mailedCode } from "./code-login";

const port = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100").port;
const adminHost = process.env.ADMIN_HOST ?? "";
const admin = `http://${adminHost}:${port}`;
const db = new PrismaClient();
// Only a *.localhost console can be reached without DNS and a certificate.
test.skip(!adminHost.endsWith("localhost"), "Set ADMIN_HOST=admin.localhost on the server and here.");
test.afterAll(() => db.$disconnect());

for (const width of [1440, 390]) {
  test.describe(`staff console at ${width}px`, () => {
    const P = `st${width}${Date.now().toString(36)}`;
    const ids: Record<string, string> = {};
    let page: Page;
    let content: Locator;
    const dialog = () => page.locator("dialog[open]").last();

    test.beforeAll(async ({ browser }) => {
      for (const [n, data] of Object.entries({ owner: { role: "ADMIN", staffRole: "OWNER" }, one: {}, two: {} } as const))
        ids[n] = (await db.user.create({ data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: `${P} ${n}`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(), ...data } })).id;
      await db.country.upsert({ where: { code: "XS" }, create: { code: "XS", name: "Staff test" }, update: {} });
      const city = await db.city.create({ data: { slug: P, name: P, asciiName: P, countryCode: "XS", lat: 1, lng: 1, timezone: "UTC" } });
      for (const n of ["keep", "drop"])
        ids[n] = (await db.venue.create({ data: { slug: `${P}-${n}`, name: `${P} ${n}`, category: "BAR", cityId: city.id, lat: city.lat, lng: city.lng } })).id;
      ids.dup = (await db.duplicateCandidate.create({ data: { entityType: "VENUE", primaryId: ids.keep, duplicateId: ids.drop, score: 0.93, reason: "same name" } })).id;
      const token = randomBytes(32).toString("hex");
      await db.session.create({ data: { userId: ids.owner, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 36e5), staffVerifiedAt: new Date() } });
      const context = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 } });
      await context.addCookies([{ name: "fo_session", value: token, url: admin }]);
      // The console sits on port 443 in production; the server compares the origin without the local port.
      // Chromium keeps its own Origin header on continue(), so the request is replayed from the test.
      await context.route((u) => u.pathname.startsWith("/api/"), async (r) =>
        r.request().method() === "GET" ? r.continue() : r.fulfill({ response: await r.fetch({ headers: { ...r.request().headers(), origin: `http://${adminHost}` } }) }));
      page = await context.newPage();
      content = page.locator("#adm-main");
    });
    test.afterAll(async () => {
      await page?.context().close();
      await db.featureFlag.deleteMany({ where: { key: `${P}-flag` } });
      await db.duplicateCandidate.deleteMany({ where: { id: ids.dup } });
      await db.venue.deleteMany({ where: { slug: { startsWith: P } } });
      await db.city.deleteMany({ where: { slug: P } });
      await db.auditLog.deleteMany({ where: { actorId: ids.owner } });
      await db.user.deleteMany({ where: { username: { startsWith: P } } });
    });

    test("suspends several accounts with the emailed code", async () => {
      await page.goto(`${admin}/admin/users`);
      const search = content.getByRole("searchbox", { name: "Search users" });
      await search.fill(P);
      await search.press("Enter");
      for (const n of ["one", "two", "owner"]) await content.getByLabel(`Select @${P}${n}`).check();
      await content.getByRole("region", { name: "Bulk actions" }).getByRole("button", { name: "Suspend", exact: true }).click();
      await dialog().getByLabel(/^Reason/).fill("Made-up accounts for a test.");
      const apply = dialog().getByRole("button", { name: "Apply to selection" });
      await expect(apply).toBeDisabled();
      const since = Date.now() - 1000;
      await dialog().getByRole("button", { name: "Email me a code" }).click();
      await dialog().getByLabel("Confirmation code from your email").fill(await mailedCode(`${P}owner@example.test`, since));
      await apply.click();
      // The owner cannot suspend their own account: the console says so instead of looking complete.
      await expect(content.getByRole("status").filter({ hasText: "Done for 2 accounts." })).toContainText(`Not changed: @${P}owner`);
      const suspended = await db.user.findMany({ where: { username: { startsWith: P }, suspended: true }, select: { id: true } });
      expect(suspended.map((u) => u.id).sort()).toEqual([ids.one, ids.two].sort());
    });

    test("decides a suspended member's appeal", async () => {
      // Old enough to come back to the person who suspended them, whoever else is on staff.
      await db.suspension.updateMany({ where: { userId: ids.one }, data: { appeal: `${P} is a real person`, appealedAt: new Date(Date.now() - 8 * 864e5) } });
      await page.goto(`${admin}/admin/queue`);
      const appeal = content.getByRole("article").filter({ hasText: `@${P}one` });
      await expect(appeal).toContainText("by you. Reason: Made-up accounts for a test.");
      await expect(appeal).toContainText(`${P} is a real person`);
      await appeal.screenshot({ path: `.local/appeal-${width}.png` });
      await appeal.getByRole("button", { name: "Lift the suspension" }).click();
      await expect(appeal).toHaveCount(0);
      expect(await db.user.findUnique({ where: { id: ids.one }, select: { suspended: true } })).toEqual({ suspended: false });
      expect(await db.suspension.count({ where: { userId: ids.one, decision: "LIFTED" } })).toBe(1);
    });

    test("creates a feature flag, turns it on and deletes it", async () => {
      await page.goto(`${admin}/admin/flags`);
      // Text typed before the page is interactive is reset, so fill and press until the dialog opens.
      await expect(async () => {
        await content.getByLabel(/^Key/).fill(`${P}-flag`);
        await content.getByLabel(/^Description/).fill("Made up for a test");
        await content.getByRole("button", { name: "Add flag" }).click();
        await expect(dialog()).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      await dialog().getByRole("button", { name: "Create" }).click();
      const row = content.getByRole("row").filter({ hasText: `${P}-flag` });
      await row.getByRole("button", { name: "Turn on" }).click();
      await dialog().getByRole("button", { name: "Turn on" }).click();
      await expect(row.getByRole("button", { name: "Turn off" })).toBeVisible();
      expect((await db.featureFlag.findUniqueOrThrow({ where: { key: `${P}-flag` } })).enabled).toBe(true);
      await row.getByRole("button", { name: "Delete" }).click();
      await dialog().getByRole("button", { name: "Delete" }).click();
      await expect(row).toHaveCount(0);
    });

    test("merges a duplicate venue", async () => {
      await page.goto(`${admin}/admin/duplicates`);
      await content.getByRole("row").filter({ hasText: `${P} drop` }).getByRole("button", { name: "Compare" }).click();
      await page.getByRole("button", { name: "Merge into primary" }).click();
      await page.getByRole("button", { name: "Merge", exact: true }).click();
      await expect(content.getByRole("row").filter({ hasText: `${P} drop` })).toHaveCount(0);
      expect((await db.duplicateCandidate.findUniqueOrThrow({ where: { id: ids.dup } })).status).toBe("MERGED");
      expect((await db.venue.findUniqueOrThrow({ where: { id: ids.drop } })).status).toBe("HIDDEN");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}

// F054: signing in is not enough; the console opens only after a fresh emailed code (works at 320 px).
test("the staff console asks for a fresh code before it opens", async ({ browser }) => {
  const P = `sv${Date.now().toString(36)}`;
  const email = `${P}@example.test`;
  const owner = await db.user.create({ data: { email, username: P, name: P, role: "ADMIN", staffRole: "OWNER", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
  const token = randomBytes(32).toString("hex");
  await db.session.create({ data: { userId: owner.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 36e5) } });
  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    await context.addCookies([{ name: "fo_session", value: token, url: admin }]);
    // Chromium keeps its own Origin header on continue(), so the request is replayed from the test with the port-less origin.
    await context.route((u) => u.pathname.startsWith("/api/"), async (r) =>
      r.request().method() === "GET" ? r.continue() : r.fulfill({ response: await r.fetch({ headers: { ...r.request().headers(), origin: `http://${adminHost}` } }) }));
    const page = await context.newPage();
    await page.goto(`${admin}/admin`);
    await expect(page.getByRole("heading", { name: "Confirm it’s you" })).toBeVisible();
    await expect(page.locator("#adm-main")).toHaveCount(0);
    expect(await page.evaluate(() => fetch("/api/console/dashboard").then((r) => r.status))).toBe(403);
    const since = Date.now() - 1000;
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect(page.getByRole("status")).toContainText("We emailed you a 6-digit code");
    await page.getByLabel("6-digit code").fill(await mailedCode(email, since));
    await page.getByRole("button", { name: "Open the staff console" }).click();
    await expect(page.locator("#adm-main")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  } finally {
    await context.close();
    await db.auditLog.deleteMany({ where: { actorId: owner.id } });
    await db.user.deleteMany({ where: { id: owner.id } });
  }
});
