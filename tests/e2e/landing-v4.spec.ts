import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test(`landing navigation and signup in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const choices = page.getByRole("navigation", { name: "Ways to meet people" });
    await expect(choices.getByRole("link")).toHaveCount(4);
    for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator("#join input[type=email]")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.getByText("What does it cost?", { exact: true }).click();
    await expect(page.getByRole("link", { name: "Compare plans" })).toHaveAttribute("href", "/pricing");
    // Measure the page as it rests: text that is still fading in has no fixed contrast yet.
    await page.waitForFunction(() => document.getAnimations().every((a) =>
      a.timeline !== document.timeline || a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity));
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations.map(({ id, nodes }) => [id, nodes.map(n => n.target)])).toEqual([]);
  });
}
