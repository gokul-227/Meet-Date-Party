import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("opens Settings with the profile, and keeps report decisions reachable from the section menu", () => {
  const src = readFileSync("src/components/account/settings.tsx", "utf8");
  const page = src.slice(src.indexOf("export function SettingsPage"));
  expect(page.indexOf("<PreferencesForm")).toBeLessThan(page.indexOf('id="appeals"'));
  expect(readFileSync("src/components/shell-modules.tsx", "utf8")).toContain('href: "/settings#appeals"');
});
