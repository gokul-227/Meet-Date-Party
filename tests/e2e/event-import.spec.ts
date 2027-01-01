import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { codeLogin } from "./code-login";

const db = new PrismaClient();
const email = `import-${Date.now()}@example.test`;
test.afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

test("organisers reach the page for many events, and visitors are asked to sign in", async ({ page }) => {
  await page.goto("/events/import");
  await expect(page).toHaveURL(/\/login\?next=%2Fevents%2Fimport/);
  await db.user.create({
    data: {
      email, username: `import_${Date.now().toString(36)}`, name: "Import organiser",
      ageConfirmedAt: new Date(), emailVerifiedAt: new Date(),
    },
  });
  await codeLogin(page.request, email);
  const answer = await page.goto("/events/import");
  expect(answer?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Add your events", level: 1 })).toBeVisible();
  await page.screenshot({ path: ".local/event-import.png", fullPage: true });
});
