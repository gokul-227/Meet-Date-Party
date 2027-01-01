// F092: one primary "+" on phones.
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

it("keeps one primary + on phones", () => {
  const css = readFileSync("src/app/social.css", "utf8");
  expect(css).toMatch(/\.mdp-app:has\(\.mdp-modulebar__create\) \.mdp-topbar \.mdp-compose-shortcut/);
});
