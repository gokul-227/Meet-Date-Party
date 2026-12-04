// IndexNow (https://www.indexnow.org): tells Bing, Yandex, Seznam, Naver and other participating engines that
// URLs were added, changed or deleted, so they recrawl without waiting for the sitemap. Free, no account needed.
// Google does not take part; it reads /sitemap.xml. The key is INDEXNOW_KEY (32 hex chars) and is served at
// /<key>.txt by src/app/indexnow-key/[key]/route.ts. Deleted URLs may be submitted too: engines then see the 404.
import { absUrl, siteUrl } from "@/lib/seo";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
/** The IndexNow protocol accepts at most 10,000 URLs per request. */
export const INDEXNOW_BATCH = 10_000;

export const indexNowKey = () => {
  const k = process.env.INDEXNOW_KEY?.trim();
  return k && /^[0-9a-f]{32}$/.test(k) ? k : null;
};

export const eventUrl = (slug: string) => absUrl(`/events/${slug}`);
export const venueUrl = (slug: string) => absUrl(`/venues/${slug}`);
export const cityUrl = (slug: string) => absUrl(`/cities/${slug}`);

export type IndexNowResult = {
  submitted: number;
  batches: { size: number; status: number; ok: boolean }[];
  skipped?: string;
};

/**
 * Submit absolute URLs on this host to IndexNow in batches of up to 10,000. Never throws: failures are reported
 * per batch (200/202 = accepted; 422 = URLs not on this host or bad key; 429 = too many requests).
 */
export async function submitIndexNow(
  urls: Iterable<string>,
  opts: { fetchImpl?: typeof fetch; endpoint?: string } = {},
): Promise<IndexNowResult> {
  const key = indexNowKey();
  if (!key) return { submitted: 0, batches: [], skipped: "INDEXNOW_KEY not set" };
  const base = siteUrl();
  const host = new URL(base).host;
  if (/^(localhost|127\.|0\.0\.0\.0)/.test(host))
    return { submitted: 0, batches: [], skipped: "local APP_URL" };
  const list = [...new Set(urls)].filter((u) => u.startsWith(base + "/"));
  const doFetch = opts.fetchImpl ?? fetch;
  const result: IndexNowResult = { submitted: 0, batches: [] };
  for (let i = 0; i < list.length; i += INDEXNOW_BATCH) {
    const urlList = list.slice(i, i + INDEXNOW_BATCH);
    let status = 0;
    try {
      const res = await doFetch(opts.endpoint ?? INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key, keyLocation: `${base}/${key}.txt`, urlList }),
        signal: AbortSignal.timeout(30_000),
      });
      status = res.status;
    } catch {
      status = 0;
    }
    const ok = status === 200 || status === 202;
    result.batches.push({ size: urlList.length, status, ok });
    if (ok) result.submitted += urlList.length;
  }
  return result;
}
