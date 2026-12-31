import { expect, it, vi } from "vitest";
import { landingSitemapEntries } from "@/lib/sitemap-landing";
const pages = vi.hoisted(() => vi.fn());
vi.mock("@/lib/things-to-do-server", () => ({ landingPages: pages }));
vi.mock("@/lib/event-archive", () => ({ archiveCities: async () => [] }));
vi.mock("@/lib/ideas-server", () => ({ ideaSitemapEntries: async () => [] }));

it("only lists the hub with an indexable weekly city guide", async () => {
  pages.mockResolvedValueOnce([]);
  expect(await landingSitemapEntries(0, 10)).toEqual([]);
  pages.mockResolvedValueOnce([{ path: "/things-to-do/example", topic: null }]);
  expect((await landingSitemapEntries(0, 10)).map(entry => entry.loc)).toEqual(["/things-to-do", "/things-to-do/example"]);
});
