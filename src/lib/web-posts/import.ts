// "From around the web" importer. Runs in the job worker (scripts/job-worker.ts), one feed after another under one
// database lock, so only one import runs at a time on the whole server. Per feed: robots.txt is honoured, requests
// to one host are at least HOST_GAP_MS apart, the feed is asked only for what changed (ETag / Last-Modified), bodies
// over MAX_BODY_BYTES are refused, and at most feed.maxItems posts are read. Posts that the source deleted (or that
// no longer pass our rules) disappear at the next refresh; posts older than RETENTION_DAYS are deleted; the table
// never holds more than MAX_ROWS rows. Global off switch: WEB_POSTS=off. Per feed: WebFeed.enabled.
import { db } from "@/lib/db";
import { withSourceLock } from "@/lib/aggregation/pipeline";
import { politeFetch, readCapped } from "@/lib/aggregation/http";
import { blockedTermsCached } from "@/lib/discovery/admin-moderation";
import { PRODUCTION_URL } from "@/lib/seo";
import { buildCityIndex, citiesOf, CITY_MIN_POPULATION, judge, type CityIndex } from "./filter";
import { parseFeed, parseLemmy, parseMastodon, urlHash, type ParsedPost } from "./parse";
import { seedWebFeeds } from "./sources";

export const RETENTION_DAYS = 30;
export const MAX_ROWS = 20_000;
export const MAX_BODY_BYTES = 3 * 1024 * 1024;
export const HOST_GAP_MS = 2_000;
export const FEEDS_PER_RUN = 6;
export const AUTHOR_CAP = 2;
const FAILURES_BEFORE_PAUSE = 10;
const DAY = 86_400_000;
export const USER_AGENT = `MeetDateParty-Reader/1.0 (+${PRODUCTION_URL}/discover/web)`;
const TOKEN = "meetdateparty-reader";

export const webPostsOff = () => /^(off|0|false|no)$/i.test(process.env.WEB_POSTS ?? "");

type Log = (msg: string, data?: Record<string, unknown>) => void;
export type Fetcher = (url: string, headers: Record<string, string>) => Promise<{ status: number; headers: Headers; text: string }>;

const fetcher: Fetcher = async (url, headers) => {
  const res = await politeFetch(url, {
    headers: { "User-Agent": USER_AGENT, ...headers },
    timeoutMs: 20_000,
    retries: 1,
    minIntervalMs: HOST_GAP_MS,
    acceptNotModified: true,
  });
  return { status: res.status, headers: res.headers, text: res.status === 304 ? "" : await readCapped(res, MAX_BODY_BYTES, new URL(url).host) };
};

// ── robots.txt (RFC 9309): our token's group, else "*"; longest matching rule wins, Allow wins ties ──
type Rule = { allow: boolean; path: string };
export function robotsRules(text: string, token = TOKEN): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1]!.toLowerCase(), value = m[2]!.trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === "allow" || field === "disallow") && current) {
      if (value || field === "allow") current.rules.push({ allow: field === "allow", path: value });
      lastWasAgent = false;
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && token.startsWith(a)));
  return (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
}

export function robotsAllows(rules: Rule[], pathAndQuery: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    if (!r.path) continue;
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (!re.test(pathAndQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

/** Tests: forget cached robots.txt files and server settings. */
export function resetCaches() {
  robotsCache.clear();
  mastodonOpen.clear();
  cityIndex = null;
}

const robotsCache = new Map<string, { at: number; rules: Rule[] | null }>();
async function allowedByRobots(url: string, fetch: Fetcher): Promise<boolean> {
  const u = new URL(url);
  let entry = robotsCache.get(u.origin);
  if (!entry || Date.now() - entry.at > DAY) {
    let rules: Rule[] | null = [];
    try {
      const r = await fetch(`${u.origin}/robots.txt`, {});
      rules = robotsRules(r.text);
    } catch (e) {
      // No robots.txt (4xx) allows everything; an unreachable one (5xx, network) means "try later".
      rules = /HTTP 4\d\d/.test((e as Error).message) ? [] : null;
    }
    entry = { at: Date.now(), rules };
    robotsCache.set(u.origin, entry);
  }
  if (!entry.rules) throw new Error("robots.txt unreachable, will retry");
  return robotsAllows(entry.rules, u.pathname + u.search);
}

/** Mastodon servers choose whether hashtag timelines are public; read only when they are. */
const mastodonOpen = new Map<string, { at: number; open: boolean }>();
async function hashtagFeedsPublic(url: string, fetch: Fetcher): Promise<boolean> {
  const origin = new URL(url).origin;
  const hit = mastodonOpen.get(origin);
  if (hit && Date.now() - hit.at < DAY) return hit.open;
  const r = await fetch(`${origin}/api/v2/instance`, { Accept: "application/json" });
  const access = (JSON.parse(r.text) as { configuration?: { timelines_access?: { hashtag_feeds?: { local?: string; remote?: string } } } })
    .configuration?.timelines_access?.hashtag_feeds;
  // Older servers have no setting: their hashtag timelines are public by default.
  const open = !access || (access.local === "public" && access.remote === "public");
  mastodonOpen.set(origin, { at: Date.now(), open });
  return open;
}

export function parseFor(kind: string, text: string): ParsedPost[] {
  if (kind === "RSS") return parseFeed(text);
  const json = JSON.parse(text) as unknown;
  return kind === "MASTODON_TAG" ? parseMastodon(json) : kind === "LEMMY" ? parseLemmy(json) : [];
}

export type Blocks = { words: string[]; hosts: string[]; authors: string[] };
export async function loadBlocks(): Promise<Blocks> {
  const [rows, terms] = await Promise.all([db.webBlock.findMany({ select: { kind: true, value: true } }), blockedTermsCached().catch(() => [])]);
  const of = (k: string) => rows.filter((r) => r.kind === k).map((r) => r.value);
  return { words: [...of("WORD"), ...terms], hosts: of("DOMAIN"), authors: of("AUTHOR") };
}

let cityIndex: { at: number; index: CityIndex } | null = null;
async function loadCityIndex(): Promise<CityIndex> {
  if (cityIndex && Date.now() - cityIndex.at < DAY) return cityIndex.index;
  const cities = await db.city.findMany({ where: { population: { gte: CITY_MIN_POPULATION } }, select: { id: true, name: true, asciiName: true, population: true } });
  cityIndex = { at: Date.now(), index: buildCityIndex(cities) };
  return cityIndex.index;
}

type FeedRow = NonNullable<Awaited<ReturnType<typeof db.webFeed.findUnique>>>;
export type FeedResult = { key: string; status: string; read: number; kept: number; removed: number; error?: string; reasons?: Record<string, number> };

/** Stores what passed, and removes this feed's posts in the same time window that the source no longer lists. */
export async function storePosts(feed: Pick<FeedRow, "id" | "topics" | "requireTopic" | "language" | "maxItems">, parsed: ParsedPost[], blocks: Blocks, cities: CityIndex, now = new Date()) {
  const cutoff = new Date(+now - RETENTION_DAYS * DAY);
  const items = parsed.slice(0, feed.maxItems);
  const reasons: Record<string, number> = {};
  const kept: { hash: string; p: ParsedPost; topics: string[] }[] = [];
  const perAuthor = new Map<string, number>();
  const said = new Set<string>();
  for (const p of items) {
    if (p.publishedAt < cutoff || p.publishedAt > new Date(+now + DAY)) {
      reasons.old = (reasons.old ?? 0) + 1;
      continue;
    }
    const v = judge(p, feed, blocks);
    if (!v.keep) {
      reasons[v.reason] = (reasons[v.reason] ?? 0) + 1;
      continue;
    }
    // At most AUTHOR_CAP posts of one author per refresh: one busy account must not fill the list.
    const who = p.authorUrl || p.author;
    const n = (perAuthor.get(who) ?? 0) + 1;
    perAuthor.set(who, n);
    if (who && n > AUTHOR_CAP) {
      reasons["author-cap"] = (reasons["author-cap"] ?? 0) + 1;
      continue;
    }
    // The same words by the same author again (a series of pictures, a repost) are one post here.
    const words = `${who}|${p.title.toLowerCase()}`;
    if (said.has(words)) {
      reasons.repeated = (reasons.repeated ?? 0) + 1;
      continue;
    }
    said.add(words);
    kept.push({ hash: urlHash(p.url), p, topics: v.topics });
  }
  for (const { hash, p, topics } of kept) {
    const data = {
      url: p.url, title: p.title, excerpt: p.excerpt, author: p.author, authorUrl: p.authorUrl, language: p.language,
      publishedAt: p.publishedAt, topics, cityIds: citiesOf(p, cities),
    };
    // hidden is never touched here: a post staff hid stays hidden.
    await db.webPost.upsert({ where: { urlHash: hash }, create: { ...data, urlHash: hash, feedId: feed.id }, update: data });
  }
  // The response covers everything the source published since its oldest item: what is missing in that window
  // was deleted at the source (or no longer passes our rules).
  let removed = 0;
  const oldest = items.reduce<Date | null>((min, p) => (!min || p.publishedAt < min ? p.publishedAt : min), null);
  if (oldest) {
    removed = (
      await db.webPost.deleteMany({
        where: { feedId: feed.id, publishedAt: { gte: oldest }, urlHash: { notIn: kept.map((k) => k.hash) } },
      })
    ).count;
  }
  return { kept: kept.length, removed, reasons };
}

export async function refreshFeed(feed: FeedRow, opts: { fetch?: Fetcher; blocks?: Blocks; cities?: CityIndex; now?: Date } = {}): Promise<FeedResult> {
  const fetch = opts.fetch ?? fetcher;
  const now = opts.now ?? new Date();
  const next = (minutes: number) => new Date(+now + minutes * 60_000);
  const done = async (status: string, data: Record<string, unknown>, nextMinutes = feed.intervalMinutes) =>
    db.webFeed.update({ where: { id: feed.id }, data: { lastStatus: status, lastFetchedAt: now, nextFetchAt: next(nextMinutes), ...data } });
  try {
    if (!(await allowedByRobots(feed.url, fetch))) {
      await done("BLOCKED", { lastError: "robots.txt does not allow this address", enabled: false });
      return { key: feed.key, status: "BLOCKED", read: 0, kept: 0, removed: 0 };
    }
    if (feed.kind === "MASTODON_TAG" && !(await hashtagFeedsPublic(feed.url, fetch))) {
      await done("BLOCKED", { lastError: "This server no longer makes hashtag timelines public", enabled: false });
      return { key: feed.key, status: "BLOCKED", read: 0, kept: 0, removed: 0 };
    }
    const headers: Record<string, string> = { Accept: feed.kind === "RSS" ? "application/atom+xml, application/rss+xml, application/xml;q=0.9" : "application/json" };
    if (feed.etag) headers["If-None-Match"] = feed.etag;
    if (feed.lastModified) headers["If-Modified-Since"] = feed.lastModified;
    const res = await fetch(feed.url, headers);
    if (res.status === 304) {
      await done("NOT_MODIFIED", { lastError: "", failures: 0 });
      return { key: feed.key, status: "NOT_MODIFIED", read: 0, kept: 0, removed: 0 };
    }
    const parsed = parseFor(feed.kind, res.text);
    const { kept, removed, reasons } = await storePosts(feed, parsed, opts.blocks ?? (await loadBlocks()), opts.cities ?? (await loadCityIndex()), now);
    await done("OK", {
      lastError: "", failures: 0,
      etag: (res.headers.get("etag") ?? "").slice(0, 200),
      lastModified: (res.headers.get("last-modified") ?? "").slice(0, 100),
    });
    return { key: feed.key, status: "OK", read: parsed.length, kept, removed, reasons };
  } catch (e) {
    const error = ((e as Error).message || "failed").slice(0, 300);
    const failures = feed.failures + 1;
    // Back off: 30 min, 1 h, 2 h ... up to a day; pause the feed after FAILURES_BEFORE_PAUSE failures in a row.
    await done("FAILED", { lastError: error, failures, ...(failures >= FAILURES_BEFORE_PAUSE ? { enabled: false } : {}) }, Math.min(1440, 30 * 2 ** Math.min(failures - 1, 6)));
    return { key: feed.key, status: "FAILED", read: 0, kept: 0, removed: 0, error };
  }
}

/** Deletes posts past the retention window, then the oldest beyond MAX_ROWS. */
export async function prune(now = new Date()) {
  const old = await db.webPost.deleteMany({ where: { publishedAt: { lt: new Date(+now - RETENTION_DAYS * DAY) } } });
  let over = 0;
  const count = await db.webPost.count();
  if (count > MAX_ROWS) {
    const edge = await db.webPost.findFirst({ orderBy: { publishedAt: "desc" }, skip: MAX_ROWS, select: { publishedAt: true } });
    if (edge) over = (await db.webPost.deleteMany({ where: { publishedAt: { lte: edge.publishedAt } } })).count;
  }
  return { old: old.count, over };
}

/**
 * One import run: seed missing feeds, refresh up to FEEDS_PER_RUN due feeds (most overdue first), prune. Skipped
 * when another run holds the lock or WEB_POSTS=off. `onlyKey` refreshes that one feed now (staff "Refresh").
 */
export async function runWebPosts(opts: { log?: Log; onlyKey?: string; fetch?: Fetcher; now?: Date } = {}) {
  const log = opts.log ?? (() => {});
  if (webPostsOff()) return { skipped: "off" as const, feeds: [] as FeedResult[] };
  const { locked, result } = await withSourceLock("web-posts", async () => {
    if (!opts.onlyKey) {
      const added = await seedWebFeeds();
      if (added.length) log("web posts: feeds added", { added: added.length });
    }
    const now = opts.now ?? new Date();
    const feeds = opts.onlyKey
      ? await db.webFeed.findMany({ where: { key: opts.onlyKey } })
      : await db.webFeed.findMany({
          where: { enabled: true, OR: [{ nextFetchAt: null }, { nextFetchAt: { lte: now } }] },
          orderBy: [{ nextFetchAt: { sort: "asc", nulls: "first" } }, { key: "asc" }],
          take: FEEDS_PER_RUN,
        });
    const blocks = await loadBlocks();
    const cities = await loadCityIndex();
    const results: FeedResult[] = [];
    for (const f of feeds) {
      const r = await refreshFeed(f, { fetch: opts.fetch, blocks, cities, now });
      results.push(r);
      log("web posts: feed", { ...r });
    }
    const pruned = await prune(now);
    if (pruned.old || pruned.over) log("web posts: pruned", pruned);
    return results;
  });
  return locked ? { skipped: null, feeds: result ?? [] } : { skipped: "locked" as const, feeds: [] as FeedResult[] };
}
