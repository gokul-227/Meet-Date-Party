import { test, expect, type APIRequestContext } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import bcrypt from "bcryptjs";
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
  suffix = randomUUID().slice(0, 8),
  pw = "UnifiedJourney!2026";
let a: any, b: any, legacy: any;
const created: string[] = [];
async function social(label: string) {
  const u = await db.user.create({
    data: {
      email: `merge-${label}-${suffix}@example.test`,
      username: `merge_${label}_${suffix}`,
      name: `Merge ${label}`,
      passwordHash: await bcrypt.hash(pw, 12),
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
  return checked(
    await c.post("/api/auth/login", {
      data: { email: u.email, password: pw },
      headers: { origin },
    }),
  );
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
  await page.getByLabel("email", { exact: true }).fill(a.email);
  await page.getByLabel("password", { exact: true }).fill(pw);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/home/);
  await page.goto("/dating/discover");
  await expect(
    page.getByRole("heading", { name: "Make room for a real connection." }),
  ).toBeVisible();
  await expect(page.getByLabel("Date of birth")).toBeVisible();
  await page.getByLabel("Date of birth").fill("1995-04-12");
  await page
    .getByRole("button", { name: "Create dating profile", exact: true })
    .click();
  await page.goto("/dating/onboarding");
  await expect(
    page.getByRole("heading", { name: "Welcome", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "All destinations" }),
  ).toContainText("Explore creators");
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: /^home$/i })).toBeVisible();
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
    page.getByRole("heading", { name: "Someone worth a hello." }),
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
  await expect(page.getByRole("heading", { name: /^home$/i })).toBeVisible();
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
test("legacy dating accounts require credential proof and retain their identity", async ({
  page,
}) => {
  const u = await social("legacy");
  await login(page.request, u);
  const { passwordHash } = await import(
    "../../modules/dating/src/server/security"
  );
  legacy = (
    await dating.query(
      "INSERT INTO users(email,password_hash,dob,email_verified) VALUES($1,$2,$3,true) RETURNING id",
      [`legacy-${suffix}@example.test`, passwordHash(pw), "1994-05-12"],
    )
  ).rows[0].id;
  await dating.query("INSERT INTO profiles(user_id,name) VALUES($1,$2)", [
    legacy,
    "Preserved legacy profile",
  ]);
  await dating.query("INSERT INTO discovery_preferences(user_id) VALUES($1)", [
    legacy,
  ]);
  await call(
    page.request,
    "/unified/link",
    { email: `legacy-${suffix}@example.test`, password: "wrong" },
    "POST",
    401,
  );
  await call(page.request, "/unified/link", {
    email: `legacy-${suffix}@example.test`,
    password: pw,
  });
  const profile = await call(page.request, "/profile/me", undefined, "GET");
  expect(profile.id).toBe(legacy);
  expect(profile.name).toBe("Preserved legacy profile");
  await call(
    page.request,
    "/auth/login",
    { email: u.email, password: pw },
    "POST",
    409,
  );
  await call(page.request, "/admin/overview", undefined, "GET", 403);
});
