import { test, expect } from "@playwright/test";
import { codeLogin } from "./code-login";
import AxeBuilder from "@axe-core/playwright";
import { mkdir, writeFile } from "node:fs/promises";
const origin = process.env.E2E_BASE_URL || "http://127.0.0.1:3100";
test("shared social layout is accessible and responsive across creator and dating surfaces", async ({
  page,
}) => {
  test.setTimeout(150000);
  await codeLogin(page.request, "alex@followersonly.test");
  const bootstrap = await page.request.get("/api/dating/v1/unified/me");
  const identity = await bootstrap.json();
  if (identity.enrollmentRequired) {
    const enroll = await page.request.post("/api/dating/v1/unified/enroll", {
      data: { dob: "1995-05-14" },
      headers: { origin },
    });
    expect(enroll.ok()).toBe(true);
  }
  await mkdir(".local/merged-ui", { recursive: true });
  const results: { route: string; width: number; violations: unknown[] }[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const route of [
      "/home",
      "/explore",
      "/dating/discover",
      "/dating/profile",
      "/settings",
    ]) {
      const r = await page.goto(route);
      expect(r?.status(), route).toBe(200);
      await expect(page.locator(".mdp-topbar")).toBeVisible();
      await expect(page.locator(".mdp-main h1").first()).toBeAttached();
      // The heading is in the server HTML already, so wait for the content itself before checking it.
      await expect(page.locator(".skeleton,.dating-loading,.mdp-main [aria-busy='true']")).toHaveCount(0, { timeout: 15000 });
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      results.push({
        route,
        width,
        violations: result.violations.map((v) => ({
          id: v.id,
          description: v.description,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
            html: n.html,
          })),
        })),
      });
      await page.screenshot({
        path:
          ".local/merged-ui/" +
          route.replaceAll("/", "-").slice(1) +
          "-" +
          width +
          ".png",
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "overflow at " + route + " " + width,
      ).toBe(true);
    }
  }
  await writeFile(
    ".local/merged-ui/accessibility.json",
    JSON.stringify(results, null, 2),
  );
  console.log(
    JSON.stringify(
      results.filter((r) => r.violations.length),
      null,
      2,
    ),
  );
  expect(errors).toEqual([]);
  expect(results.flatMap((r) => r.violations)).toEqual([]);
});
