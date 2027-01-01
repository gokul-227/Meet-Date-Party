// Sitemap section "guides": the /things-to-do hub, every indexable landing page (city, "tonight" and topic pages
// with at least INDEX_MIN_ITEMS upcoming items), every page of the city event archives and the /ideas pages. Kept in its own file so
// src/lib/sitemap.ts only wires it in.
import { landingPages } from "@/lib/things-to-do-server";
import { ARCHIVE_PAGE_SIZE, archiveCities, archiveHref } from "@/lib/event-archive";
import { LANGS, TEXT, cityLang, localHref } from "@/lib/things-to-do-local";
import { INDEX_MIN_ITEMS } from "@/lib/things-to-do";
import { ideaSitemapEntries } from "@/lib/ideas-server";

type Entry = { loc: string; lastmod?: Date; changefreq?: string; priority?: number };

async function entries(): Promise<Entry[]> {
  const [pages, cities, ideas] = await Promise.all([landingPages(), archiveCities(), ideaSitemapEntries()]);
  // "All events in <city>" archives: every page of each indexable archive (src/lib/event-archive.ts).
  const archives = cities
    .filter((c) => c.count >= INDEX_MIN_ITEMS)
    .flatMap((c) =>
      Array.from({ length: Math.ceil(c.count / ARCHIVE_PAGE_SIZE) }, (_, i) => ({ loc: archiveHref(c.slug, null, i + 1), changefreq: "daily", priority: i ? 0.4 : 0.6 })),
    );
  return [
    ...(pages.some(p => p.topic === null) ? [{ loc: "/things-to-do", changefreq: "daily", priority: 0.8 }] : []),
    ...pages.map((p) => ({ loc: p.path, lastmod: p.lastmod, changefreq: "daily", priority: p.topic ? 0.6 : 0.7 })),
    // The same pages in the language of the city (topic x timeframe hubs exist in English only).
    ...LANGS.filter((lang) => pages.some((p) => p.topic === null && cityLang({ slug: p.city, countryCode: p.country }) === lang)).map((lang) => ({ loc: TEXT[lang].base, changefreq: "daily", priority: 0.7 })),
    ...pages.flatMap((p) => {
      const lang = p.hub ? null : cityLang({ slug: p.city, countryCode: p.country });
      return lang ? [{ loc: localHref(lang, p.city, p.topic), lastmod: p.lastmod, changefreq: "daily", priority: p.topic ? 0.6 : 0.7 }] : [];
    }),
    ...archives,
    ...ideas,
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
