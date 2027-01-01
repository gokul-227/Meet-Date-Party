// /events/import is a page of the Events module, not an event called "import": it must not end in a 404.
import { expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: () => { throw new Error("no database lookup expected"); } }) }));

it("treats /events/import like /events/new when building page metadata", async () => {
  const { discoveryMetadata, MISSING } = await import("@/lib/seo");
  const meta = await discoveryMetadata(["events", "import"]);
  expect(meta).not.toBe(MISSING);
  expect(meta).toBeNull();
});

it("does not prefetch an event called import", async () => {
  const src = (await import("node:fs")).readFileSync("src/lib/discovery/prefetch-server.ts", "utf8");
  expect(src).toContain('!["new", "import", "tickets", "calendar"].includes(a)');
});
