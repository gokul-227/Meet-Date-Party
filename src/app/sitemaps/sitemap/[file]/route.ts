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
    // A temporary read failure must not look like a withdrawn inventory.
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "900" },
    });
  }
  return new Response(body, { headers: SITEMAP_HEADERS });
}
