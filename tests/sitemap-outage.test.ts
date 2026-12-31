import { expect, it, vi } from "vitest";
import { GET as index } from "@/app/sitemap.xml/route";
import { GET as shard } from "@/app/sitemaps/sitemap/[file]/route";

vi.mock("@/lib/sitemap", async importOriginal => {
  const fail = async () => { throw Error("unavailable"); };
  return { ...await importOriginal<typeof import("@/lib/sitemap")>(), sitemapFiles: fail, sitemapChunkXml: fail };
});

it("asks for another crawl after temporary read errors", async () => {
  const file = "pages-0.xml";
  const chunk = await shard(new Request("https://example.org/" + file), { params: Promise.resolve({ file }) });
  for (const response of [await index(), chunk]) {
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("900");
  }
});
