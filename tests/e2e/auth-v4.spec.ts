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
