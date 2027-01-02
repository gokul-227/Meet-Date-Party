import { expect, test } from "@playwright/test";

test("the first community search displays its results even with a slow response", async ({ page }) => {
  await page.route("**/api/hubs/communities?*", async (route) => {
    // Let the filter change and the city listener update before the response arrives.
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({ json: { items: [], total: 0, hasMore: false, nextOffset: null } });
  });
  await page.goto("/communities");
  const search = page.getByRole("search", { name: "Communities", exact: true });
  await search.getByRole("searchbox").fill("Weekend walks");
  await search.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No communities match your filters", { exact: true })).toBeVisible();
});
