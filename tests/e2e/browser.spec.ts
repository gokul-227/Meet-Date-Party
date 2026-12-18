import { test, expect } from "@playwright/test";
import { testPng } from "./test-image";
import { codeLogin, seedCode, signUpWithCode } from "./code-login";
const origin = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const credentials = { email: "alex@followersonly.test" };
test("subscriber signs in through UI, reads feed and updates profile", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(credentials.email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  // Replace the mailed code with a known one (newest code wins), then type it.
  const code = await seedCode(credentials.email);
  await page.getByLabel("6-digit code").fill(code);
  await expect(page).toHaveURL(/\/home/);
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeAttached();
  await expect(page.locator(".ui-post").first()).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel(/^display name/i)).toHaveValue(
    "Alex Harper",
  );
  const save = page.getByRole("button", { name: /save & continue|save changes|save profile|save settings/i }).first();
  for (const name of ["Alex H", "Alex Harper"]) {
    await page.getByLabel(/^display name/i).fill(name);
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/settings") && r.request().method() === "POST");
    await save.click();
    expect((await saved).status()).toBe(200);
    await page.reload();
    await expect(page.getByLabel(/^display name/i)).toHaveValue(name);
  }
});
test("public creator discovery and intentional responsive shell at all requested widths", async ({
  page,
}) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  for (const width of [1440, 1280, 1024, 768, 390, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/creators");
    await expect(
      page.getByRole("heading", { name: "Creators", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".pg-creator").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBe(false);
    if (width <= 760) await expect(page.locator(".mdp-bottom-nav")).toBeVisible();
    await page.screenshot({
      path: `.local/qa-screenshots/creators-${width}.png`,
      fullPage: true,
    });
  }
  expect(failures).toEqual([]);
});
test("protected application and admin routes do not disclose privileged content", async ({
  page,
}) => {
  // The staff console does not exist on the public host (SEC-008), signed in or not.
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await expect(
    page.getByText("Platform administration", { exact: true }),
  ).toHaveCount(0);
  await codeLogin(page.request, credentials.email);
  expect((await page.goto("/admin/users"))?.status()).toBe(404);
  await expect(page.locator(".admin-row")).toHaveCount(0);
});

test("all specified routes load without runtime or API error states for their authorized role", async ({
  page,
}) => {
  test.setTimeout(180000);
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  const assertReady = async (route: string) => {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator("h1").first()).toBeAttached();
    await expect(page.locator(".skeleton, .mdp-skeleton, .mdp-skeleton-page, .adm-loading")).toHaveCount(0);
    expect(
      await page.locator('.error[role="alert"]').allTextContents(),
      route,
    ).toEqual([]);
    await expect(page.locator("main")).not.toBeEmpty();
  };
  for (const route of [
    "/",
    "/about",
    "/creators",
    "/terms",
    "/privacy",
    "/login",
    "/register",
    "/verify-email",
    "/maya",
    "/maya/posts",
    "/maya/media",
  ])
    await assertReady(route);
  for (const [email, routes] of [
    [
      "alex@followersonly.test",
      [
        "/home",
        "/feed",
        "/explore",
        "/notifications",
        "/messages",
        "/subscriptions",
        "/bookmarks",
        "/settings",
        "/creator/settings",
      ],
    ],
    [
      "maya@followersonly.test",
      [
        "/creator/dashboard",
        "/creator/posts",
        "/creator/posts/new",
        "/creator/subscribers",
        "/creator/earnings",
        "/creator/analytics",
        "/creator/messages",
        "/creator/settings",
      ],
    ],
    [
      "admin@followersonly.test",
      [
        "/admin",
        "/admin/users",
        "/admin/creators",
        "/admin/reports",
        "/admin/content",
        "/admin/transactions",
      ],
    ],
  ] as const) {
    await codeLogin(page.request, email);
    // The staff console answers only on the admin host (the edge proxy sets this header in production).
    if (email.startsWith("admin@"))
      await page.setExtraHTTPHeaders({ "x-forwarded-host": process.env.ADMIN_HOST || "admin.meet-date-party.com" });
    for (const route of routes) await assertReady(route);
  }
  expect(failures).toEqual([]);
});

test("creator publishes private media and a subscriber unlocks and messages through the UI", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const creatorContext = await browser.newContext();
  const fanContext = await browser.newContext();
  const creator = await creatorContext.newPage();
  const fan = await fanContext.newPage();
  creator.setDefaultTimeout(10000);
  fan.setDefaultTimeout(10000);
  const suffix = Date.now().toString(36);
  const username = `ui_fan_${suffix}`;
  const name = username; // code sign-up starts with the username as display name
  const email = username + "@example.test";
  let postId: string | undefined;
  let transactionId: string | undefined;
  try {
    await codeLogin(creator.request, "maya@followersonly.test");
    await signUpWithCode(fan.request, email, username);
    await creator.goto("/creator/posts/new");
    const body = `A private studio lesson ${suffix}`;
    const preview = `Members-only browser QA ${suffix}`;
    await creator.getByRole("textbox", { name: /^Post/ }).fill(body);
    await creator.getByLabel(/^Public preview/).fill(preview);
    await creator
      .getByRole("combobox", { name: /Visibility/ })
      .selectOption("SUBSCRIBERS");
    await creator.getByLabel(/^Photos and videos/).setInputFiles({
      name: "studio.png",
      mimeType: "image/png",
      buffer: await testPng(),
    });
    await expect(
      creator.getByText("1 attachment uploaded", { exact: true }),
    ).toBeVisible();
    await creator.getByRole("checkbox", { name: /I own this content/ }).check();
    const saveResponse = creator.waitForResponse(
      (r) => r.url().endsWith("/api/posts") && r.request().method() === "POST",
    );
    await creator
      .getByRole("button", { name: "Save post", exact: true })
      .click();
    const saved = await saveResponse;
    expect(saved.status(), await saved.text()).toBe(201);
    postId = (await saved.json()).id;
    await fan.goto("/maya");
    const lockedPost = fan.locator(".ui-post").filter({ hasText: preview });
    await expect(lockedPost.locator(".locked")).toBeVisible();
    await expect(fan.getByText(body, { exact: true })).toHaveCount(0);
    await fan.getByRole("button", { name: /^Subscribe ·/ }).click();
    await expect(fan.getByRole("dialog")).toBeVisible();
    await fan
      .getByRole("dialog")
      .getByRole("button", { name: "Start subscription" })
      .click();
    await expect(fan.getByText(body, { exact: true })).toBeVisible();
    await expect(
      fan.locator(".ui-post").filter({ hasText: body }).locator("img"),
    ).toBeVisible();
    const subscriptions = await (
      await fan.request.get("/api/subscriptions")
    ).json();
    transactionId = subscriptions
      .find((s: { creatorId: string }) => s.creatorId === "user-maya")
      .transactions.find(
        (t: { status: string }) => t.status === "SUCCEEDED",
      ).id;
    await fan.getByRole("button", { name: "Message", exact: true }).click();
    await expect(fan).toHaveURL(/\/messages\?conversation=/);
    const text = `UI conversation ${suffix}`;
    await fan.getByLabel("Message", { exact: true }).fill(text);
    await fan
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await expect(
      fan.locator(".msg__bubble").filter({ hasText: text }),
    ).toBeVisible();
    await creator.goto("/creator/messages");
    await creator.getByRole("button", { name: new RegExp(name) }).click();
    await expect(
      creator.locator(".msg__bubble").filter({ hasText: text }),
    ).toBeVisible();
  } finally {
    if (transactionId)
      await fan.request.post("/api/subscriptions/refund", {
        data: { transactionId },
        headers: { origin },
      });
    if (postId)
      await creator.request.post(`/api/posts/${postId}/delete`, {
        data: {},
        headers: { origin },
      });
    await creatorContext.close().catch(() => {});
    await fanContext.close().catch(() => {});
  }
});
