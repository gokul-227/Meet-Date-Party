import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`shell search supports keyboard dismissal and clearing history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/discover");
    const search = page.getByRole("search", { name: "Whole site" });
    const input = search.getByRole("combobox", { name: "Search Meet-Date-Party" });
    async function open() {
      // Under the dev server a click can land before hydration: retry until the popup opens.
      await expect(async () => {
        if (width === 390 && !(await input.isVisible())) {
          await page.locator(".mdp-search-toggle").click();
          await expect(input).toBeVisible({ timeout: 1_000 });
        }
        if (!(await search.locator(".mdp-suggestions").count())) await input.click({ timeout: 1_000 });
        await expect(input).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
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

test("desktop shortcuts preserve section links and grouped search destinations", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/search?*", route => route.fulfill({ json: { results: {
    events: [{ id: "event", title: "Test concert", href: "/events/test-concert" }],
    venues: [{ id: "venue", name: "Test concert hall", href: "/venues/test-hall" }],
  } } }));
  await page.goto("/discover");
  const rail = page.locator(".mdp-left-sidebar");
  await expect(rail.getByRole("link", { name: "Create your account" })).toBeVisible();
  const everything = rail.getByRole("button", { name: "All of Meet-Date-Party" });
  // The first click can land before hydration under the dev server: retry until the section opens.
  await expect(async () => {
    if ((await everything.getAttribute("aria-expanded")) !== "true") await everything.click();
    await expect(everything).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(rail.locator(".mdp-drawer-tabs")).toBeHidden();
  await rail.getByRole("button", { name: "See more", exact: true }).click();
  await expect(rail.locator('a[href="/settings"]')).toBeVisible();
  const search = page.getByRole("search", { name: "Whole site" });
  await search.getByRole("combobox", { name: "Search Meet-Date-Party" }).fill("concert");
  const popup = search.getByRole("dialog", { name: "Search suggestions" });
  for (const label of ["Events", "Places"]) await expect(popup.getByText(label, { exact: true })).toBeVisible();
  await expect(popup.getByRole("link", { name: "Test concert", exact: true })).toHaveAttribute("href", "/events/test-concert");
  await expect(popup.getByRole("link", { name: "Test concert hall", exact: true })).toHaveAttribute("href", "/venues/test-hall");
});
