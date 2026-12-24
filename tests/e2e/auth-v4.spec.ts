import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const route of ["/login", "/register"]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${route} passwordless entry in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(route);
      const email = page.locator('.acc-entry input[type="email"]');
      await expect(email).toBeVisible();
      await expect(page.getByRole("link", { name: "Meet-Date-Party home" })).toHaveCount(1);
      for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(email).toBeInViewport();
      }
      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations.map(v => v.id)).toEqual([]);
    });
  }
}

for (const route of ["/login", "/register"]) {
  test(`${route} recovers from an expired code and preserves the destination`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: route === "/login" ? "light" : "dark" });
    await page.setViewportSize({ width: 360, height: 900 });
    let requests = 0;
    await page.route("**/api/auth/code/request", (request) =>
      request.fulfill({ json: { resendIn: ++requests === 1 ? 2 : 30, expiresIn: 600 } }),
    );
    let attempts = 0;
    await page.route("**/api/auth/code/verify", (request) =>
      ++attempts === 1
        ? request.fulfill({ status: 400, json: { error: "That code has expired." } })
        : request.fulfill({ json: { next: null } }),
    );
    await page.goto(route + "?next=%2Fdiscover");
    const email = page.getByLabel("Email address");
    await email.fill("contact@meet-date-party.com");
    const send = page.getByRole("button", { name: "Email me a sign-in code" });
    await send.click();
    const code = page.getByLabel("6-digit code", { exact: true });
    const resend = page.getByRole("button", { name: /Resend code/ });
    await expect(resend).toBeDisabled();
    await code.fill("123456");
    await expect(code).toHaveAccessibleDescription(/That code has expired/);
    await expect(code).toBeFocused();
    await expect(code).toHaveValue("");
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
    await resend.click();
    await expect(page.getByRole("status").filter({ hasText: "We sent a new" })).toBeVisible();
    await expect(resend).toBeDisabled();
    await page.getByRole("button", { name: "Use a different email" }).click();
    await expect(email).toHaveValue("contact@meet-date-party.com");
    await send.click();
    await code.fill("654321");
    await expect(page).toHaveURL(/\/discover$/);
    expect(requests).toBe(3);
    expect(attempts).toBe(2);
  });
}
