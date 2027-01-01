import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BRAND } from "@/lib/brand-colors";

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const tokens = readFileSync("src/app/tokens.css", "utf8");

it("keeps the TypeScript mirror in step with tokens.css", () => {
  expect(tokens).toContain(`--pink-600: ${BRAND.fill};`);
  expect(tokens).toContain(`--brand-text: ${BRAND.text};`);
  expect(tokens).toContain(`--pink-50: ${BRAND.soft};`);
});

it("meets WCAG AA for text on and in the accent", () => {
  expect(ratio("#ffffff", BRAND.fill)).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#ffffff", BRAND.deep)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(BRAND.text, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  expect(ratio(BRAND.text, "#f0f2f5")).toBeGreaterThanOrEqual(4.5);
  expect(ratio(BRAND.text, BRAND.soft)).toBeGreaterThanOrEqual(4.5);
});

it("keeps every stop of the create-button gradient readable under white text", () => {
  const strong = tokens.match(/--brand-gradient-strong: ([^;]+);/)![1];
  const stops = strong.match(/#[0-9a-f]{6}/gi)!;
  expect(stops.length).toBeGreaterThanOrEqual(3);
  for (const s of stops) expect(ratio("#ffffff", s), s).toBeGreaterThanOrEqual(4.5);
});

it("dark theme accent text is readable on dark surfaces", () => {
  const dark = tokens.slice(tokens.indexOf(':root[data-theme="dark"]'));
  const text = dark.match(/--brand-text: (#[0-9a-f]{6})/i)![1];
  const hover = dark.match(/--brand-hover: (#[0-9a-f]{6})/i)![1];
  expect(ratio(text, "#252728")).toBeGreaterThanOrEqual(4.5);
  expect(ratio(text, "#1c1c1d")).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#ffffff", hover)).toBeGreaterThanOrEqual(4.5);
});

it("uses the create-button gradient on the section Create buttons", () => {
  const css = readFileSync("src/app/social.css", "utf8");
  expect(css).toMatch(/\.mdp-module__create\.ui-btn--soft,\n\.mdp-modulebar__create \{\n  background: var\(--brand-gradient-strong\);/);
});
