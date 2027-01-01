import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { codeLogin } from "./code-login";

const db = new PrismaClient();
const tag = `post${Date.now().toString(36)}`;
const email = `${tag}@example.test`;
test.afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

test("a member without a creator page posts, and after a suspension cannot be read", async ({ page }) => {
  const user = await db.user.create({
    data: { email, username: tag, name: "Plain member", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() },
  });
  await codeLogin(page.request, email);
  await page.goto("/creator/posts/new");
  await expect(page.getByRole("radio", { name: "Subscribers" })).toHaveCount(0);
  await page.getByPlaceholder("What do you want to share?").fill(`Hello from ${tag}`);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your post is live" })).toBeVisible();
  await expect.poll(() => db.post.count({ where: { authorId: user.id, visibility: "PUBLIC", published: true } })).toBe(1);
  await page.goto("/creator/posts");
  await expect(page.getByText(`Hello from ${tag}`)).toBeVisible();
  await page.screenshot({ path: ".local/member-post.png", fullPage: true });
  expect(await (await page.request.get("/api/feed")).text()).toContain(tag);
  const refused = await page.request.post("/api/posts", {
    headers: { origin: new URL(page.url()).origin },
    data: { body: "x", preview: "x", visibility: "SUBSCRIBERS", published: true, mediaIds: [], consent: true },
  });
  expect(refused.status()).toBe(403);
  await db.user.update({ where: { id: user.id }, data: { suspended: true } });
  expect(await (await page.request.get("/api/feed")).text()).not.toContain(tag);
});
