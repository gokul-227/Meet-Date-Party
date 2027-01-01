import { test, expect, type APIRequestContext } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { codeLogin, requestCodeInUi, seedCode } from "./code-login";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
try {
  process.loadEnvFile();
} catch {}
const db = new PrismaClient(),
  dating = new pg.Pool({
    connectionString:
      process.env.DATING_DATABASE_URL ||
      "postgres://pairly:pairly_local@127.0.0.1:55439/pairly",
  });
const origin = process.env.E2E_BASE_URL || "http://127.0.0.1:3100",
  suffix = randomUUID().slice(0, 8);
let a: any, b: any, legacy: any;
const created: string[] = [];
async function social(label: string) {
  const u = await db.user.create({
    data: {
      email: `merge-${label}-${suffix}@example.test`,
      username: `merge_${label}_${suffix}`,
      name: `Merge ${label}`,
      ageConfirmedAt: new Date(),
      emailVerifiedAt: new Date(),
    },
  });
  created.push(u.id);
  return u;
}
async function checked(r: any, status = 200) {
  expect(r.status(), await r.text()).toBe(status);
  return r.json();
}
async function login(c: APIRequestContext, u: any) {
  return codeLogin(c, u.email);
}
async function call(
  c: APIRequestContext,
  path: string,
  data?: any,
  method = "POST",
  status = 200,
) {
  return checked(
    await c.fetch("/api/dating/v1" + path, {
      method,
      data,
      headers: { origin },
    }),
    status,
  );
}
async function prepared(c: APIRequestContext, u: any) {
  await login(c, u);
  await call(c, "/unified/enroll", { dob: "1995-04-12" });
  const image = await sharp({
    create: { width: 500, height: 700, channels: 3, background: "#8ea8c4" },
  })
    .png()
    .toBuffer();
  await checked(
    await c.post("/api/dating/v1/profile/photos", {
      multipart: {
        photo: { name: "test.png", mimeType: "image/png", buffer: image },
      },
      headers: { origin },
    }),
    201,
  );
  // New photos wait for a check (staff or the local photo worker); this stands in for its approval.
  await dating.query(
    "UPDATE profile_photos SET moderation_status='approved' WHERE user_id IN (SELECT dating_user_id FROM identity_links WHERE fo_user_id=$1)",
    [u.id],
  );
  await call(
    c,
    "/profile/me",
    {
      name: u.name,
      bio: "Thoughtful conversations and shared weekend adventures.",
      gender: "nonbinary",
      city: "Synthetic Cove",
      latitude: -65,
      longitude: 140,
      location_consent: true,
      interests: ["Coffee", "Books"],
      onboarding_step: 13,
      complete: true,
    },
    "PATCH",
  );
  const me = await call(c, "/profile/me", undefined, "GET");
  u.datingId = me.id;
  return me;
}
test.afterAll(async () => {
  await dating.query(
    "DELETE FROM users WHERE id IN (SELECT dating_user_id FROM identity_links WHERE fo_user_id=ANY($1::text[]))",
    [created],
  );
  if (legacy) await dating.query("DELETE FROM users WHERE id=$1", [legacy]);
  await db.user.deleteMany({ where: { id: { in: created } } });
  await dating.end();
  await db.$disconnect();
});
test("one shared login opens dating enrollment and preserves creator navigation", async ({
  page,
}) => {
  a = await social("alpha");
  await page.goto("/login");
  await requestCodeInUi(page, a.email);
  await page.getByLabel("6-digit code").fill(await seedCode(a.email));
  await expect(page).toHaveURL(/home/);
  await page.goto("/dating/discover");
  await expect(
    page.getByRole("heading", { name: "Set up your dating profile" }),
  ).toBeVisible();
  await expect(page.getByLabel("Date of birth")).toBeVisible();
  await page.getByLabel("Date of birth").fill("1995-04-12");
  await page
    .getByRole("button", { name: "Create dating profile", exact: true })
    .click();
  await page.goto("/dating/onboarding");
  await expect(
    page.getByRole("heading", { name: "Start with you", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "People", exact: true }),
  ).toBeVisible();
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeAttached();
  const bootstrap = await call(page.request, "/unified/me", undefined, "GET");
  expect(bootstrap.enrollmentRequired).toBe(false);
  a.datingId = bootstrap.datingUserId;
  await page.screenshot({
    path: ".local/merger-screenshots/home-desktop.png",
    fullPage: true,
  });
});
test("shared accounts match and exchange realtime messages on the same app origin", async ({
  browser,
  page,
}) => {
  a = await social("river");
  b = await social("rowan");
  await prepared(page.request, a);
  const peer = await browser.newContext(),
    peerPage = await peer.newPage();
  await prepared(peer.request, b);
  await call(page.request, `/discovery/${b.datingId}/like`);
  const match = await call(peer.request, `/discovery/${a.datingId}/like`);
  expect(match.matched).toBe(true);
  const cid = match.conversationId;
  await page.goto("/dating/messages/" + cid);
  await peerPage.goto("/dating/messages/" + cid);
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("A hello from our unified community.");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(
    peerPage.getByText("A hello from our unified community.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Read/)).toBeVisible();
  await page.screenshot({
    path: ".local/merger-screenshots/dating-chat.png",
    fullPage: true,
  });
  await page.goto("/dating/discover");
  await expect(
    page.getByRole("heading", { name: "Discover", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: ".local/merger-screenshots/dating-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: ".local/merger-screenshots/dating-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeAttached();
  await checked(
    await page.request.post("/api/auth/logout", {
      data: {},
      headers: { origin },
    }),
  );
  await call(page.request, "/profile/me", undefined, "GET", 401);
  await call(page.request, "/unified/me", undefined, "GET", 401);
  await db.user.update({ where: { id: b.id }, data: { suspended: true } });
  await call(peer.request, "/profile/me", undefined, "GET", 401);
  await peer.close();
});
test("there is no standalone dating login or credential linking", async ({
  page,
}) => {
  const u = await social("legacy");
  await login(page.request, u);
  await call(page.request, "/unified/link", { email: u.email, password: "x" }, "POST", 404);
  await call(page.request, "/auth/login", { email: u.email, password: "x" }, "POST", 404);
  // Public host: staff APIs do not exist (SEC-008). Admin host: still refused for ordinary members.
  await call(page.request, "/admin/overview", undefined, "GET", 404);
  const onAdminHost = await page.request.get("/api/dating/v1/admin/overview", {
    headers: { "x-forwarded-host": process.env.ADMIN_HOST || "admin.meet-date-party.com" },
  });
  expect([401, 403, 409]).toContain(onAdminHost.status());
});
