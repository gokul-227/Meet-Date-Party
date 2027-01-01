// Public pages and the app use the same tabs in the same order, so the navigation does not jump between them.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("matches the app's tab order and leads to every feature through Menu", () => {
  const pub = readFileSync("src/components/public-bar.tsx", "utf8");
  const tabs = pub.slice(pub.indexOf("const tabs"), pub.indexOf("] as const;"));
  const names = [...tabs.matchAll(/\["\w+", "[^"]+", "([^"]+)"/g)].map((m) => m[1]);
  expect(names).toEqual(["Home", "Events", "Dating", "Communities", "Discover", "Menu"]);
  expect(tabs).toContain('"/everything"');
});

it("puts Log in before the Join free button, as the app bar does", () => {
  const acc = readFileSync("src/components/public-bar-account.tsx", "utf8");
  expect(acc.indexOf("Log in")).toBeLessThan(acc.indexOf("Join free"));
});
