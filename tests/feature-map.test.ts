import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { FEATURE_GROUPS, FIRST_STEPS } from "@/lib/feature-map";
import { isKnownDiscoveryPath } from "@/lib/discovery/known-paths";

const all = FEATURE_GROUPS.flatMap((g) => g.items);

it("lists every feature once, each with a plain one-line description", () => {
  const hrefs = all.map((f) => f.href);
  expect(new Set(hrefs).size).toBe(hrefs.length);
  for (const f of all) {
    expect(f.what.length, f.label).toBeGreaterThan(10);
    expect(f.what.length, f.label).toBeLessThan(110);
    expect(f.href.startsWith("/"), f.href).toBe(true);
  }
});

it("links only to screens the routers render", () => {
  for (const f of [...all, ...FIRST_STEPS]) {
    const path = f.href.split(/[?#]/)[0];
    expect(isKnownDiscoveryPath(path.split("/").filter(Boolean)), f.href).toBe(true);
  }
});

it("covers the main sections of the navigation", () => {
  const shell = readFileSync("src/components/social-shell.tsx", "utf8");
  const hrefs = new Set(all.map((f) => f.href));
  for (const m of shell.slice(shell.indexOf("const MORE"), shell.indexOf("];", shell.indexOf("const MORE"))).matchAll(/href: "([^"]+)"/g))
    if (m[1] !== "/everything") expect(hrefs.has(m[1]), m[1]).toBe(true);
});

it("is reachable from the menu, the phone drawer and Home", () => {
  expect(readFileSync("src/components/social-shell.tsx", "utf8")).toContain('href: "/everything"');
  expect(readFileSync("src/components/shell-popovers.tsx", "utf8")).toContain('href="/everything"');
  expect(readFileSync("src/components/everything/first-steps.tsx", "utf8")).toContain('href="/everything"');
  expect(isKnownDiscoveryPath(["everything"])).toBe(true);
  expect(isKnownDiscoveryPath(["everything", "x"])).toBe(false);
});
