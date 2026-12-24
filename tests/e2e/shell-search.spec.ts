import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`shell search supports keyboard dismissal and clearing history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/discover");
    const search = page.getByRole("search", { name: "Whole site" });
    const input = search.getByRole("textbox");
    async function open() {
      if (width === 390) await page.locator(".mdp-search-toggle").click();
      await input.click();
    }
    await open();
    await input.fill("concerts");
    await expect(search.getByText("Searching…")).toHaveCount(0);
    await expect(search.getByText("Suggestions unavailable")).toHaveCount(0);
    await input.press("Escape");
    await expect(search.locator(".mdp-suggestions")).toHaveCount(0);
    await input.press("Enter");
    await expect(page).toHaveURL(/discover\/search\?q=concerts/);
    await page.goto("/discover");
    await open();
    await expect(search.getByRole("link", { name: "concerts" })).toBeVisible();
    await search.getByRole("button", { name: "Clear history" }).click();
    await expect(search.getByText("Recent searches")).toHaveCount(0);
  });
}
