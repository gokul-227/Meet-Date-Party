// Today's Search Console "Request indexing" list (docs/ops/SEO-DAILY.md). Read-only: it queries the database for
// hub pages that qualify right now and prints at most 10 URLs (Google's manual quota is about 10 a day per
// property) that are not yet listed anywhere in SEO-DAILY.md (the day lists or the log). Requesting stays manual in
// the Search Console UI: never the Indexing API (it only supports JobPosting and BroadcastEvent pages).
//
//   npx tsx scripts/seo-daily-queue.ts            # 10 URLs
//   npx tsx scripts/seo-daily-queue.ts --limit 5
import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { archiveCities, archiveHref } from "@/lib/event-archive";
import { HUB_MIN_ITEMS, MIN_ITEMS, thingsToDoHref } from "@/lib/things-to-do";
import { cityHubs, landingCounts } from "@/lib/things-to-do-server";

const ORIGIN = "https://meet-date-party.com";
const args = process.argv.slice(2);
const limit = Math.min(10, Math.max(1, Number(args.includes("--limit") ? args[args.indexOf("--limit") + 1] : 10) || 10));

async function main() {
  const doc = readFileSync(path.resolve(import.meta.dirname, "../docs/ops/SEO-DAILY.md"), "utf8");
  const done = new Set([...doc.matchAll(/https:\/\/meet-date-party\.com(\/[^\s|)]*)/g)].map((m) => m[1].replace(/\/$/, "") || "/"));
  const [cities, counts] = await Promise.all([archiveCities(), landingCounts()]);
  const byWeek = [...counts.values()].sort((a, b) => b.week - a.week);
  // Priority: archive first pages (crawl path to every event), then city guides, then this weekend's busiest hubs.
  const candidates: [string, string][] = [
    ...cities.filter((c) => c.count >= MIN_ITEMS).map((c) => [archiveHref(c.slug), `${c.count} events`] as [string, string]),
    ...byWeek.filter((c) => c.week >= MIN_ITEMS).map((c) => [thingsToDoHref(c.slug), `${c.week} this week`] as [string, string]),
    ...byWeek
      .flatMap((c) => cityHubs(c).map((h) => ({ c, h })))
      .filter(({ h }) => h.count >= HUB_MIN_ITEMS)
      .sort((a, b) => b.h.count - a.h.count)
      .map(({ c, h }) => [thingsToDoHref(c.slug, h.topic.slug, h.when), `${h.count} ${h.when}`] as [string, string]),
  ];
  const seen = new Set<string>();
  const today = candidates.filter(([p]) => !done.has(p) && !seen.has(p) && seen.add(p)).slice(0, limit);
  console.log(`# Request indexing, ${new Date().toISOString().slice(0, 10)} (${today.length} of max ${limit})`);
  today.forEach(([p, why], i) => console.log(`${i + 1}. ${ORIGIN}${p}   (${why})`));
  if (!today.length) console.log("Nothing new qualifies. See 'Day 5 onwards' in docs/ops/SEO-DAILY.md.");
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
