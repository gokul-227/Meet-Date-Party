import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith(".tsx") ? [join(dir, f.name)] : []));

// A blank alt text is unreadable for screen readers and would also drop the "Symbol picture" label of stand-in photos.
it("never gives a picture a blank alt text", () => {
  expect(files("src").filter((f) => /alt="\s+"/.test(readFileSync(f, "utf8")))).toEqual([]);
});
