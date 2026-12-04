// Sitemap index (SEO): one entry per sitemap chunk (src/lib/sitemap.ts), each with the newest lastmod it holds.
import {
  sitemapFiles,
  sitemapIndexXml,
  SITEMAP_HEADERS,
  SITEMAP_SECTIONS,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  try {
    return new Response(sitemapIndexXml(await sitemapFiles(now), now), {
      headers: SITEMAP_HEADERS,
    });
  } catch {
    // Database unavailable: list the first chunk of each section so crawlers still find the files.
    const files = SITEMAP_SECTIONS.map((s) => ({
      name: `${s}-0`,
      lastmod: null,
    }));
    return new Response(sitemapIndexXml(files, now), {
      headers: { ...SITEMAP_HEADERS, "cache-control": "no-store" },
    });
  }
}
