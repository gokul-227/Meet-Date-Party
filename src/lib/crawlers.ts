/**
 * Crawlers that collect text for AI training or sell SEO data. They bring no visitors and slow the site for members,
 * so they skip the single event pages. Search engines and AI search crawlers (OAI-SearchBot, ChatGPT-User,
 * Claude-SearchBot, PerplexityBot) are not listed: they send people here.
 */
export const BULK_CRAWLERS = ["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "meta-externalagent", "Amazonbot", "SemrushBot", "AhrefsBot", "MJ12bot", "DotBot", "DataForSeoBot"];

/**
 * Crawl pace. One small server builds about three fresh pages a second; crawlers reading thousands of different
 * pages (never in the edge cache) can take all of it. People always come first: a signed-in member, a real browser,
 * a link preview or a page fetched for someone's question is never slowed. Automated readers share a budget per group and get
 * "429, come back later" above it, which search engines and AI crawlers respect without dropping the page.
 */
export type CrawlGroup = "search" | "ai-search" | "other";

const FOR_A_PERSON = /facebookexternalhit|facebot|twitterbot|slackbot|slack-imgproxy|whatsapp|telegrambot|discordbot|linkedinbot|pinterest(?!bot)|skypeuripreview|signal|mastodon|bluesky|chatgpt-user|claude-user|perplexity-user|uptime/i;
const SEARCH = /googlebot|google-inspectiontool|storebot-google|googleother|bingbot|applebot|duckduckbot|yandex|baiduspider|qwantbot|qwantify|seznambot|ecosia/i;
const AI_SEARCH = /perplexitybot|oai-searchbot|claude-searchbot|exasearchbot|mistralai|youbot|phindbot|duckassistbot/i;
const ANY_BOT = /bot\b|crawler|spider|scrapy|headless|python-requests|python-httpx|aiohttp|go-http-client|okhttp|java\/|libwww|wget/i;
// Every current browser sends at least one of these on a page request; automation posing as a browser often sends none.
const BROWSER_HEADERS = ["accept-language", "sec-fetch-mode", "sec-fetch-dest"];

/** Which budget a request counts against; null for people and for tools acting for a person right now. */
export function crawlGroup(headers: { get(name: string): string | null }): CrawlGroup | null {
  const ua = headers.get("user-agent") || "";
  if (FOR_A_PERSON.test(ua)) return null;
  if (SEARCH.test(ua)) return "search";
  if (AI_SEARCH.test(ua)) return "ai-search";
  if (!ua || ANY_BOT.test(ua)) return headers.get("cf-connecting-ip") || ua ? "other" : null;
  // Posing as a browser. Without the edge in front (local work, health checks) nobody is slowed.
  if (headers.get("cf-connecting-ip") && /mozilla/i.test(ua) && !BROWSER_HEADERS.some((h) => headers.get(h))) return "other";
  return null;
}

/** Pages per second and the burst allowed after a quiet time. All groups together stay well below what the server can build. */
export const CRAWL_PACE: Record<CrawlGroup, { perSecond: number; burst: number }> = {
  search: { perSecond: 0.8, burst: 30 },
  "ai-search": { perSecond: 0.5, burst: 10 },
  other: { perSecond: 0.15, burst: 5 },
};
/** Drawing a share picture takes the time of several pages. */
export const PICTURE_COST = 3;

const buckets = new Map<CrawlGroup, { tokens: number; at: number }>();
/** Takes `cost` from the group's budget. Returns 0 when the request may go on, else the seconds to wait. */
export function crawlWait(group: CrawlGroup, cost = 1, now = Date.now()): number {
  const { perSecond, burst } = CRAWL_PACE[group];
  const b = buckets.get(group) ?? { tokens: burst, at: now };
  b.tokens = Math.min(burst, b.tokens + (Math.max(0, now - b.at) / 1000) * perSecond);
  b.at = now;
  buckets.set(group, b);
  if (b.tokens >= cost) {
    b.tokens -= cost;
    return 0;
  }
  // A wide spread, so that many waiting readers do not come back in the same second.
  return 60 + Math.floor(Math.random() * 240);
}
export function resetCrawlBudgets() {
  buckets.clear();
}
