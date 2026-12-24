import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test(`Discover search in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/discover");
    const header = page.locator(".dsc-hero");
    const input = header.getByLabel(/^Search events/);
    await expect(input).toBeVisible();
    for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    const result = await new AxeBuilder({ page }).include(".dsc-hero").analyze();
    expect(result.violations.map(v => v.id)).toEqual([]);
    await input.fill(" a ");
    await expect(header.getByRole("button", { name: "Search" })).toBeDisabled();
    await input.fill(" food & music ");
    await input.press("Enter");
    await expect(page).toHaveURL(url => url.pathname === "/discover/search" && url.searchParams.get("q") === "food & music");
  });
}
