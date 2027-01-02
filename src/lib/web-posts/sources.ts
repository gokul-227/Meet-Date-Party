// The feeds "From around the web" starts with. Each was checked on 2027-01-01: the terms page below allows reading
// it automatically and showing a title, a short excerpt and a link with credit on a commercial site (notes in
// docs/ops/WEB_POSTS.md and docs/data-sources/DATA_SOURCE_REGISTER.md). No images are shown from any of them.
// seedWebFeeds() adds missing rows and never changes or re-enables a row staff edited or switched off.
import { db } from "@/lib/db";

export type WebFeedSeed = {
  key: string;
  kind: "MASTODON_TAG" | "LEMMY" | "RSS";
  name: string;
  url: string;
  homepage: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  termsUrl: string;
  language?: string;
  topics?: string[];
  requireTopic?: boolean;
  intervalMinutes?: number;
  maxItems?: number;
  /** false: added switched off, with `offNote` shown to staff, until the owner decides. */
  enabled?: boolean;
  offNote?: string;
};

export const TERMS_CHECKED = new Date("2027-01-01T00:00:00Z");

// mastodon.social: hashtag timelines are public (instance setting timelines_access.hashtag_feeds = public). Its
// terms (https://mastodon.social/terms, effective 2026-08-31, read 2027-01-01) tell members: "Anyone, or any
// computer, might access your Content via RSS aggregators and readers, embed your Content in web pages and other
// media, or index and store your Content". We also honour each author's own opt-outs (parse.ts).
const MASTODON_TAGS: [tag: string, topics: string[]][] = [
  ["livemusic", ["concerts"]],
  ["concert", ["concerts"]],
  ["gig", ["concerts"]],
  ["konzert", ["concerts"]],
  ["concierto", ["concerts"]],
  ["festival", ["festivals"]],
  ["musicfestival", ["festivals", "concerts"]],
  ["nightlife", ["nightlife"]],
  ["techno", ["nightlife"]],
  ["clubbing", ["nightlife"]],
  ["dancing", ["theatre"]],
  ["salsa", ["theatre"]],
  ["streetfood", ["food-drink"]],
  ["foodie", ["food-drink"]],
  ["party", ["nightlife"]],
  ["rave", ["nightlife"]],
  ["housemusic", ["nightlife"]],
  ["karaoke", ["nightlife"]],
  ["liveband", ["concerts"]],
  ["openmic", ["theatre"]],
  ["standupcomedy", ["theatre"]],
];

const mastodon = (tag: string, topics: string[], host = "mastodon.social", intervalMinutes = 120): WebFeedSeed => ({
  key: `mastodon:${host}:${tag}`,
  kind: "MASTODON_TAG",
  name: host === "mastodon.social" ? `Mastodon #${tag}` : `Mastodon (${host}) #${tag}`,
  url: `https://${host}/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=40`,
  homepage: `https://${host}/tags/${encodeURIComponent(tag)}`,
  license: "Author's own public post",
  licenseUrl: `https://${host}/terms`,
  attribution: "Public post on Mastodon",
  termsUrl: `https://${host}/terms`,
  topics,
  requireTopic: true,
  intervalMinutes,
  maxItems: 40,
});

// mastodon.online: run by the same operator (Mastodon GmbH). Hashtag timelines are public (timelines_access.hashtag_feeds
// = public, checked 2027-01-02). Its terms (effective 2026-08-31, read 2027-01-02 via /api/v1/instance/terms_of_service)
// carry the same sentence: "Anyone, or any computer, might access your Content via RSS aggregators and readers, embed
// your Content in web pages and other media, or index and store your Content in search engines and databases". A new
// version is announced for 2027-01-22: read it again then. Fewer tags and a slower refresh, since many of its posts
// also reach mastodon.social (the same original is stored once).
const MASTODON_ONLINE_TAGS = ["livemusic", "concert", "festival", "nightlife", "techno", "streetfood", "karaoke", "openmic"];

// lemmy.world: the public post list needs no account. Its terms (https://legal.lemmy.world/tos/, read 2027-01-01)
// allow "any provided method to interact with Lemmy.World, as long as it is in good faith"; the bot rules are about
// accounts that post, which we never do. They state no licence for members' posts; the owner decided on 2027-01-02 to
// show title, short excerpt and link. Removed, NSFW and bot posts are dropped (parse.ts).
const LEMMY: [community: string, name: string, topics: string[]][] = [
  ["concertsph", "Lemmy · Concerts Philippines", ["concerts"]],
  ["rennes_concerts", "Lemmy · Concerts à Rennes", ["concerts"]],
  ["concerts@lemmy.ml", "Lemmy · Concerts", ["concerts"]],
  ["glastonburyfestival@feddit.uk", "Lemmy · Glastonbury Festival", ["festivals"]],
  ["music", "Lemmy · Music", []],
];

const lemmy = ([community, name, topics]: (typeof LEMMY)[number]): WebFeedSeed => ({
  key: `lemmy:lemmy.world:${community}`,
  kind: "LEMMY",
  name,
  url: `https://lemmy.world/api/v3/post/list?community_name=${encodeURIComponent(community)}&sort=New&limit=30`,
  homepage: `https://lemmy.world/c/${community}`,
  license: "Author's own public post",
  licenseUrl: "https://legal.lemmy.world/tos/",
  attribution: "Public post on Lemmy",
  termsUrl: "https://legal.lemmy.world/tos/",
  topics,
  requireTopic: topics.length === 0,
  intervalMinutes: 360,
  maxItems: 30,
});

// The Conversation: articles under CC BY-ND 4.0; "it's OK to put our articles on pages with ads"; extracts ("the
// first few lines ... then 'Read the full article on The Conversation'") are allowed with a link. But authors must be
// credited with their institutions (parse.ts keeps them), "you can't systematically republish all of our articles" and
// republishers use their page view counter (https://theconversation.com/republishing-guidelines, read 2027-01-01). We
// never republish: title, extract and link only, and only for articles that name one of our topics. Images are not
// covered. Switched on by the owner's decision of 2027-01-02.
const CONVERSATION: [edition: string, label: string][] = [
  ["africa", "Africa"],
  ["au", "Australia"],
  ["ca", "Canada"],
  ["uk", "UK"],
  ["us", "US"],
];

const conversation = ([edition, label]: (typeof CONVERSATION)[number]): WebFeedSeed => ({
  key: `rss:theconversation-${edition}-arts`,
  kind: "RSS",
  name: `The Conversation (${label})`,
  url: `https://theconversation.com/${edition}/arts/articles.atom`,
  homepage: `https://theconversation.com/${edition}/arts`,
  license: "CC BY-ND 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-nd/4.0/",
  attribution: "Read the full article on The Conversation (CC BY-ND 4.0)",
  termsUrl: "https://theconversation.com/republishing-guidelines",
  requireTopic: true,
  intervalMinutes: 360,
  maxItems: 25,
});

export const WEB_FEED_SEEDS: WebFeedSeed[] = [
  ...MASTODON_TAGS.map(([tag, topics]) => mastodon(tag, topics)),
  ...MASTODON_ONLINE_TAGS.map((tag) => mastodon(tag, MASTODON_TAGS.find(([t]) => t === tag)![1], "mastodon.online", 240)),
  ...LEMMY.map(lemmy),
  ...CONVERSATION.map(conversation),
  {
    // Global Voices: CC BY 3.0, adapting allowed "even commercially"; link to the original story and name the author,
    // link the licence (https://globalvoices.org/about/global-voices-attribution-policy/, updated 2025-04-09, read
    // 2027-01-01). Photos from other creators are not covered: none shown.
    key: "rss:globalvoices-arts-culture",
    kind: "RSS",
    name: "Global Voices",
    url: "https://globalvoices.org/-/topics/arts-culture/feed/",
    homepage: "https://globalvoices.org/-/topics/arts-culture/",
    license: "CC BY 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
    attribution: "Global Voices, CC BY 3.0, shortened",
    termsUrl: "https://globalvoices.org/about/global-voices-attribution-policy/",
    requireTopic: true,
    intervalMinutes: 360,
    maxItems: 15,
  },
];

/** Adds the seed feeds that do not exist yet (on, unless the seed says off). Existing rows are left as staff set them. */
export async function seedWebFeeds(): Promise<string[]> {
  const existing = new Set((await db.webFeed.findMany({ select: { key: true } })).map((f) => f.key));
  const missing = WEB_FEED_SEEDS.filter((s) => !existing.has(s.key));
  if (!missing.length) return [];
  await db.webFeed.createMany({
    data: missing.map((s) => ({
      key: s.key, kind: s.kind, name: s.name, url: s.url, homepage: s.homepage, license: s.license, licenseUrl: s.licenseUrl,
      attribution: s.attribution, termsUrl: s.termsUrl, termsCheckedAt: TERMS_CHECKED, language: s.language ?? "",
      topics: s.topics ?? [], requireTopic: s.requireTopic ?? true, intervalMinutes: s.intervalMinutes ?? 120,
      maxItems: s.maxItems ?? 40, enabled: s.enabled ?? true, lastError: s.enabled === false ? (s.offNote ?? "") : "",
    })),
    skipDuplicates: true,
  });
  return missing.map((s) => s.key);
}
