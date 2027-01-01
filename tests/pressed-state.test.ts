import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("shows a chosen, locked button (Going) at full strength instead of faded", () => {
  const css = readFileSync("src/app/discovery-shell.css", "utf8");
  expect(css).toMatch(/\.mdp-btn\[aria-pressed="true"\]:disabled \{ opacity: 1;/);
  expect(css.indexOf('.mdp-btn[aria-pressed="true"]:disabled')).toBeGreaterThan(css.indexOf(".mdp-btn:disabled {"));
});
