// Click depth of every sitemap URL (SEO): a breadth-first crawl of the internal link graph from the home page of a
// running app, compared with the sitemap (src/lib/sitemap.ts, read from the database). Goal: every indexable event
// at most 3 clicks from home (home → "All events in <city>" → archive page n → event).
//
//   npx tsx scripts/seo-click-depth.ts                       # crawls http://127.0.0.1:3000
//   npx tsx scripts/seo-click-depth.ts --base http://127.0.0.1:3123 --max-depth 3
//
// Pages are fetched signed out, like Googlebot. To keep the crawl small, pages at the last level before
// --max-depth are fetched only when they are hubs (not event/venue/organizer/artist/community detail pages);
// skipping them can only make a depth look larger, never smaller. Exit code 1 when an event is deeper than
// --max-depth or unreachable.
import { db } from "@/lib/db";
import { sitemapFileEntries, sitemapFiles } from "@/lib/sitemap";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const BASE = arg("--base", "http://127.0.0.1:3000").replace(/\/$/, "");
const MAX = Number(arg("--max-depth", "3"));
const CONCURRENCY = Number(arg("--concurrency", "8"));
const DETAIL = /^\/(events|venues|organizers|artists|communities)\/[^/]+$/;

const norm = (href: string): string | null => {
  try {
    const u = new URL(href, BASE + "/");
    if (u.origin !== new URL(BASE).origin && !/^https:\/\/(www\.)?meet-date-party\.com$/.test(u.origin)) return null;
    const p = u.pathname.replace(/\/$/, "") || "/";
    if (/^\/(api|_next|og|sitemaps?|media)\b/.test(p) || /\.\w{2,4}$/.test(p)) return null;
    return p;
  } catch {
    return null;
  }
};

async function links(path: string): Promise<string[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(BASE + path, { redirect: "follow", headers: { "user-agent": "mdp-click-depth/1.0" }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok || !(r.headers.get("content-type") ?? "").includes("text/html")) return [];
      const html = await r.text();
      const out = new Set<string>();
      for (const m of html.matchAll(/<a\b[^>]*?\shref="([^"#]*)/g)) {
        const p = norm(m[1].replace(/&amp;/g, "&"));
        if (p) out.add(p);
      }
      return [...out];
    } catch {
      /* retry once */
    }
  }
  return [];
}

async function main() {
  // Sitemap URLs (paths), per section.
  const want = new Map<string, string>();
  for (const f of await sitemapFiles()) {
    const section = f.name.startsWith("events_") ? "events" : f.name.split("-")[0];
    for (const e of await sitemapFileEntries(f.name)) {
      const p = norm(e.loc);
      if (p) want.set(p, section);
    }
  }
  const depth = new Map<string, number>([["/", 0]]);
  let level = ["/"];
  for (let d = 0; d < MAX && level.length; d++) {
    const fetchable = d === MAX - 1 ? level.filter((p) => !DETAIL.test(p)) : level;
    const next: string[] = [];
    let i = 0;
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        while (i < fetchable.length) {
          const p = fetchable[i++];
          for (const l of await links(p))
            if (!depth.has(l)) {
              depth.set(l, d + 1);
              next.push(l);
            }
        }
      }),
    );
    console.error(`depth ${d}: fetched ${fetchable.length} pages, found ${next.length} new URLs`);
    level = next;
  }
  const bySection = new Map<string, { total: number; max: number; deeper: string[] }>();
  for (const [p, section] of want) {
    const s = bySection.get(section) ?? { total: 0, max: 0, deeper: [] };
    const d = depth.get(p);
    s.total++;
    if (d === undefined) s.deeper.push(p);
    else s.max = Math.max(s.max, d);
    bySection.set(section, s);
  }
  console.log(`Base ${BASE}; crawled to depth ${MAX}; ${depth.size} internal URLs seen; ${want.size} sitemap URLs.`);
  for (const [section, s] of [...bySection].sort()) {
    console.log(
      `${section.padEnd(12)} ${String(s.total).padStart(6)} URLs · max depth ${s.deeper.length ? `>${MAX}` : s.max} · beyond ${MAX} clicks: ${s.deeper.length}` +
        (s.deeper.length ? ` (e.g. ${s.deeper.slice(0, 3).join(", ")})` : ""),
    );
  }
  const ev = bySection.get("events");
  console.log(ev ? `EVENTS: ${ev.total} indexable, max click depth ${ev.deeper.length ? `>${MAX}` : ev.max}, ${ev.deeper.length} beyond ${MAX}.` : "EVENTS: none in the sitemap.");
  await db.$disconnect();
  if (ev?.deeper.length) process.exit(1);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(2);
});
