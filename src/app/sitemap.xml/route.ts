// Sitemap index (SEO): one entry per sitemap chunk (src/lib/sitemap.ts), each with the newest lastmod it holds.
import {
  sitemapFiles,
  sitemapIndexXml,
  SITEMAP_HEADERS,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  try {
    return new Response(sitemapIndexXml(await sitemapFiles(now)), {
      headers: SITEMAP_HEADERS,
    });
  } catch {
    // A temporary read failure must not look like a withdrawn inventory.
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "900" },
    });
  }
}
