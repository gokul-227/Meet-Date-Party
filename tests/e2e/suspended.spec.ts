import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { requestCodeInUi, seedCode } from "./code-login";

const db = new PrismaClient();
const tag = `susp${Date.now().toString(36)}`;
const email = `${tag}@example.test`;
test.afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
  await db.$disconnect();
});

test("a suspended member sees the reason only after the code, and can appeal", async ({ page }) => {
  const user = await db.user.create({
    data: {
      email, username: tag, name: "Suspended member", suspended: true, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(),
      suspensions: { create: { reason: "Repeated spam links" } },
    },
  });
  await page.goto("/login");
  const code = await requestCodeInUi(page, email);
  await expect(page.getByText("Repeated spam links")).toHaveCount(0);
  await code.fill(await seedCode(email));
  await expect(page.getByRole("heading", { name: "Your account is suspended" })).toBeVisible();
  await expect(page.getByText("Repeated spam links")).toBeVisible();
  await page.screenshot({ path: ".local/suspended.png", fullPage: true });
  await page.getByLabel("Why should we change this?").fill("Those links were not mine, my account was used by someone else.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("We have your appeal.")).toBeVisible();
  expect(await db.suspension.count({ where: { userId: user.id, appealedAt: { not: null } } })).toBe(1);
});
