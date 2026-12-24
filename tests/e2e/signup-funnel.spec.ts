import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { seedCode } from "./code-login";

try {
  process.loadEnvFile();
} catch {}

test.describe("sign-up funnel improvements", () => {
  test("public pricing and dating preview show Join free with preserved return URL", async ({ page }) => {
    await page.goto("/pricing");
    const join = page.getByRole("link", { name: "Join free" }).first();
    await expect(join).toBeVisible();
    await expect(join).toHaveAttribute("href", /\/register\?next=%2Fpricing/);

    await page.goto("/dating/discover");
    await expect(page).toHaveURL(/\/dating\/discover$/);
    await expect(page.getByRole("heading", { name: /Date people who go to the same things/i })).toBeVisible();
    const datingJoin = page.getByRole("link", { name: "Join free" }).first();
    await expect(datingJoin).toHaveAttribute("href", /\/register\?next=%2Fdating%2Fdiscover/);
  });

  test("new email-code sign-up shows spam hint, asks for name + one consent box, and resumes next directly", async ({ page }) => {
    const db = new PrismaClient();
    const suffix = Date.now().toString(36);
    const email = `funnel_${suffix}@example.test`;
    try {
      await page.goto("/register?next=%2Fpricing");
      await page.getByLabel("Email address", { exact: true }).fill(email);
      await page.getByRole("button", { name: "Email me a sign-in code" }).click();

      await expect(page.getByLabel("6-digit code")).toBeVisible();
      await expect(page.getByText(/spam or junk folder/i)).toBeVisible();
      await expect(page.getByText(/Resend code in \d+s/i)).toBeVisible();

      const code = await seedCode(email);
      await page.getByLabel("6-digit code").fill(code);

      await expect(page).toHaveURL(/\/complete-profile\?next=%2Fpricing/);
      // Resolve metadata before streaming so a creator fallback cannot silently return a 404.
      const pending = await page.request.get(page.url(), { headers: { "User-Agent": "Twitterbot" } });
      expect(pending.status()).toBe(200);
      expect(await pending.text()).toMatch(/<meta name="robots" content="noindex/);
      await page.getByLabel("Your name").fill("Funnel Tester");
      await page.getByRole("checkbox", { name: /I am 18 or older/i }).check();
      await page.getByRole("button", { name: "Continue" }).click();

      // Returns directly to /pricing instead of forcing the 3-step /welcome wizard.
      await expect(page).toHaveURL(/\/pricing/);

      // A suggestion is not permission to store a home city.
      await page.goto("/welcome");
      const forward = page.getByRole("button", { name: "Continue", exact: true });
      const heading = page.getByRole("heading", { level: 1 });
      await forward.click();
      await expect(heading).toBeFocused();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await expect(heading).toBeFocused();
      await forward.click();
      await forward.click();
      await expect(heading).toBeFocused();
      const save = page.waitForRequest((req) => req.method() === "POST" && new URL(req.url()).pathname === "/api/profile/me");
      await page.getByRole("button", { name: "Show my Home" }).click();
      const payload = (await save).postDataJSON();
      expect(payload).not.toHaveProperty("homeCitySlug");
      expect(payload).not.toHaveProperty("showInGoTogether");
      await expect(page).toHaveURL(/\/home$/);

      const member = await db.user.findUniqueOrThrow({ where: { email } });
      await db.userProfile.update({
        where: { userId: member.id },
        data: { interests: ["jazz"], intents: ["TRAVEL", "EVENT_COMPANION"], showInGoTogether: true },
      });
      await page.goto("/welcome");
      await forward.click();
      await forward.click();
      const visibility = page.getByRole("checkbox", { name: /Find people to go with/ });
      await expect(visibility).toBeChecked();
      await visibility.uncheck();
      const dating = page.getByRole("checkbox", { name: /open to dating/ });
      // Hold the save so even a fast local response exercises the pending state.
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => { resume = resolve; });
      await page.route("**/api/profile/me", async (route) => {
        if (route.request().method() === "POST") await gate;
        await route.continue();
      });
      await page.getByRole("button", { name: "Show my Home" }).click();
      try {
        await expect(visibility).toBeDisabled();
        await expect(dating).toBeDisabled();
      } finally {
        resume();
      }
      await expect(page).toHaveURL(/\/home$/);
      expect(await db.userProfile.findUniqueOrThrow({ where: { userId: member.id } })).toMatchObject({
        interests: ["jazz"], intents: ["TRAVEL"], showInGoTogether: false,
      });
    } finally {
      await db.user.deleteMany({ where: { email } }).catch(() => {});
      await db.$disconnect();
    }
  });
});
