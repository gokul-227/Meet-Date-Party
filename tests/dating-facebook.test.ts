// Dating pages in the agreed look: tokens only (no leftover pink layer), a 360 px left panel, and cards
// edge to edge on phones.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/app/dating.css", "utf8");

it("has no hard-coded pink, glow or shadow-on-hover layer", () => {
  for (const c of ["#b91f48", "#e4405f", "#f4d8e1", "drop-shadow(", "gradient("]) expect(css).not.toContain(c);
  expect(css).not.toMatch(/:is\(button, a\):hover \{ box-shadow/);
});

it("uses the section panel width and blue-soft selected chips", () => {
  expect(css).toMatch(/\.dt-app \{\s*display: grid;\s*grid-template-columns: var\(--module-w, 360px\) minmax\(0, 1fr\);/);
  expect(css).toContain('.dt-filter[aria-pressed="true"]) { background: var(--brand-soft); color: var(--brand-soft-text); }');
});

it("runs dating cards edge to edge on phones", () => {
  expect(css).toMatch(/@media \(max-width: 680px\) \{\s*\.dt-main \{\s*gap: var\(--space-2\);\s*padding-inline: 0;/);
});
