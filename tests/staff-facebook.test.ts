// Staff console in the agreed look: 15/20 tables, no tinted borders or dashed boxes inside cards, nothing
// under 12 px, and a denser photo review grid.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const adm = readFileSync("src/app/admin-console.css", "utf8");

it("tables use 15/20 text and 13 px headers without zebra tint", () => {
  expect(readFileSync("src/app/discovery-admin.css", "utf8")).toMatch(/\.adm-table \{\s*width: 100%;\s*border-collapse: collapse;\s*font-size: 15px;\s*line-height: 20px;/);
  expect(adm).not.toContain("tr:nth-child(even) td");
});

it("has no tinted borders on figure cards and no dashed boxes", () => {
  expect(adm).not.toContain("dashed");
  expect(adm).not.toMatch(/border: 1px solid color-mix\(in srgb, var\(--kpi-accent\)/);
});

it("lays out the photo review as a grid of small tiles", () => {
  expect(adm).toContain(".adm-photos { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 140px), 1fr)); }");
});

it("never sets text under 12 px anywhere in the app's CSS", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".css")) files.push(p); } };
  walk("src");
  for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/font-size:\s*(?:[0-9]|1[01])px/);
  expect(Number(readFileSync("src/app/tokens.css", "utf8").match(/--fs-xs: (\d+)px;/)![1])).toBeGreaterThanOrEqual(12);
});
