// Sitemap section "guides": the /things-to-do hub plus every indexable landing page (city, "tonight" and topic pages
// with at least MIN_ITEMS upcoming items). Kept in its own file so src/lib/sitemap.ts only wires it in.
import { landingPages } from "@/lib/things-to-do-server";

type Entry = { loc: string; lastmod?: Date; changefreq?: string; priority?: number };

async function entries(): Promise<Entry[]> {
  const pages = await landingPages();
  return [
    { loc: "/things-to-do", changefreq: "daily", priority: 0.8 },
    ...pages.map((p) => ({ loc: p.path, lastmod: p.lastmod, changefreq: "daily", priority: p.topic ? 0.6 : 0.7 })),
  ];
}

export async function landingSitemapStats() {
  const all = await entries();
  const lastmod = all.reduce<Date | null>((m, e) => (e.lastmod && (!m || e.lastmod > m) ? e.lastmod : m), null);
  return { count: all.length, lastmod };
}

export async function landingSitemapEntries(skip: number, take: number) {
  return (await entries()).slice(skip, skip + take);
}
