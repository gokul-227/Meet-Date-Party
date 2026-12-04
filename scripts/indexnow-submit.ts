// Submit every URL in the sitemap (static pages, cities, upcoming events, venues, communities) to IndexNow.
// Needs DATABASE_URL, APP_URL (https://meet-date-party.com) and INDEXNOW_KEY. See docs/ops/SEO.md.
//
//   npx tsx scripts/indexnow-submit.ts             # submit everything
//   npx tsx scripts/indexnow-submit.ts --dry-run   # only count the URLs
//   npx tsx scripts/indexnow-submit.ts --section events
import { db } from "@/lib/db";
import { submitIndexNow } from "@/lib/indexnow";
import { absUrl } from "@/lib/seo";
import { sitemapChunkEntries, sitemapFiles } from "@/lib/sitemap";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const si = args.indexOf("--section");
const only = si >= 0 ? args[si + 1] : null;

async function main() {
  const urls: string[] = [];
  for (const f of await sitemapFiles()) {
    const [section, n] = f.name.split("-");
    if (only && section !== only) continue;
    const entries = await sitemapChunkEntries(section as never, Number(n));
    urls.push(...entries.map((e) => absUrl(e.loc)));
    console.log(`${f.name}: ${entries.length} URLs`);
  }
  console.log(`total: ${urls.length} URLs`);
  if (dryRun) return;
  const res = await submitIndexNow(urls);
  console.log(JSON.stringify(res));
  if (res.skipped || res.batches.some((b) => !b.ok)) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
