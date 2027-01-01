// F092: on phones the top bar's "Join free" is the one main action; the join bar is left out and focus stays clear
// of the fixed bars.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { clearanceFor } from "@/lib/focus-clear";

const css = readFileSync("src/app/public-pages.css", "utf8");
const phone = css.slice(css.indexOf("/* F092:"), css.indexOf("/* Event pages on phones"));

it("leaves the join bar out on phones but keeps the invite banner", () => {
  expect(phone).toMatch(/@media \(max-width: 900px\)[\s\S]*\.gate-bar:not\(\.gate-bar--invite\) \{\s*display: none;/);
  expect(phone).not.toMatch(/position: fixed/);
  expect(css).toMatch(/body \.gate-bar\.gate-bar--invite \{\s*position: static;\s*display: flex;/);
});

it("keeps keyboard focus clear of the fixed top bar and tab bar", () => {
  expect(phone).toContain("scroll-padding-top: calc(var(--topbar-h, 56px) + 16px)");
  expect(phone).toContain("scroll-padding-bottom: calc(var(--mdp-bottom-bar-h, 0px) + 16px)");
});

it("counts the join bar as shown only when it is on screen", () => {
  const src = readFileSync("src/components/auth-gate/prompts.tsx", "utf8");
  expect(src).toContain("if (!barRef.current?.getClientRects().length) return;");
});

it("moves a focused element clear of the bar that covers it", () => {
  // Link at 590-630 under a tab bar at 584-640 (viewport 640): scroll down 62 px so it ends 16 px above the bar.
  expect(clearanceFor({ top: 590, bottom: 630 }, { top: 584, bottom: 640 }, 640)).toBe(62);
  // Link at 30-60 under a 56 px top bar: scroll up 42 px.
  expect(clearanceFor({ top: 30, bottom: 60 }, { top: 0, bottom: 56 }, 640)).toBe(-42);
});

it("keeps the public top bar's Search button clear of Join free at 320 px", () => {
  // The name beside the logo is dropped at 380 px and below; the logo (named by the link) stays.
  expect(css).toMatch(/@media \(max-width: 380px\) \{[^@]*\.pub-brand__word \{\s*display: none;/);
});
