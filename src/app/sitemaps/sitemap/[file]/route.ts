// One sitemap chunk (SEO): /sitemaps/sitemap/<section>-<n>.xml, listed by the index at /sitemap.xml.
// Data and limits live in src/lib/sitemap.ts.
import { notFound } from "next/navigation";
import {
  eventSegmentEntries,
  parseEventSegment,
  parseSitemapFile,
  sitemapChunkXml,
  SITEMAP_HEADERS,
  urlsetXml,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const file = (await params).file;
  const seg = parseEventSegment(file);
  const parsed = seg ? null : parseSitemapFile(file);
  if (!seg && !parsed) notFound();
  let body: string;
  try {
    body = seg
      ? urlsetXml(await eventSegmentEntries(seg.city, seg.month, seg.chunk))
      : await sitemapChunkXml(parsed!.section, parsed!.chunk);
  } catch {
    // Database unavailable: an empty sitemap is better than a 500 for crawlers; do not let it be cached long.
    return new Response(urlsetXml([]), {
      headers: { ...SITEMAP_HEADERS, "cache-control": "no-store" },
    });
  }
  return new Response(body, { headers: SITEMAP_HEADERS });
}
