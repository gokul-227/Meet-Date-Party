// What "From around the web" keeps and drops, and what each post is about. Pure, unit-tested.
//   - Topics: parties, concerts, clubs, festivals, nightlife, dance, food, dating and going out (slugs match the
//     /things-to-do topics where one exists). A feed with requireTopic keeps only posts that name one.
//   - Dropped: 18+ content, hate, spam and pure advertising, politics and gossip about private people, replies.
//     Staff add words, web addresses and authors to the block list (WebBlock) and to moderation.blockedTerms.
//   - Cities: only when the post clearly names one (a whole word with a capital letter, or a hashtag), among cities
//     of at least CITY_MIN_POPULATION people whose name is not shared with another such city or a common word.
import { screenText } from "@/lib/text-screen";
import { hostOf, type ParsedPost } from "./parse";

export const WEB_TOPICS = ["concerts", "nightlife", "festivals", "theatre", "food-drink", "singles"] as const;
export type WebTopic = (typeof WEB_TOPICS)[number];
export const TOPIC_LABEL: Record<WebTopic, string> = {
  concerts: "Concerts and live music",
  nightlife: "Parties and nightlife",
  festivals: "Festivals",
  theatre: "Dance and shows",
  "food-drink": "Food and drink",
  singles: "Dating and meeting people",
};

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Word stems in English, French, Spanish, Portuguese, Italian, German and Dutch, plus common hashtags.
const TOPIC_RULES: [WebTopic, RegExp][] = [
  ["concerts", /\b(concerts?|concierto\w*|concerto\w*|konzert\w*|gig|gigs|live ?music|livemusic|musique live|musica en vivo|musica ao vivo|musica dal vivo|livemuziek|band|bands|tour dates?|setlist|open mic|jazz ?club|jam session|recital|orchestra|opera|choir|singer|songwriter|festival lineup)\b/],
  ["nightlife", /\b(party|parties|partying|nightlife|night ?out|clubbing|club ?night|nightclub\w*|rave\w*|techno|house music|dj|djs|dj ?set|dance ?floor|dancefloor|soiree|fiesta\w*|festa|discoteca|disco|boiler ?room|afterparty|after ?party|bar ?crawl|pub ?crawl|karaoke|cocktail\w*|nachtleben|vida nocturna|vie nocturne|uitgaan|ausgehen)\b/],
  ["festivals", /\b(festival\w*|fest|fete de la musique|carnival|carnaval|karneval|open ?air|openair|oktoberfest|street ?fair|feria|sagra|kermis)\b/],
  ["theatre", /\b(dance|dancing|danse|danza|tanz\w*|salsa|bachata|tango|swing dance|ballet|theatre|theater|teatro|comedy|stand-?up|cabaret|burlesque show|musical|drag show|circus|cirque)\b/],
  ["food-drink", /\b(food|foodie|restaurant\w*|brunch|dinner|street ?food|food ?truck\w*|food ?market|tasting|wine|beer|brewery|craft beer|cafe|coffee|gastronom\w*|cuisine|cocina|comida|essen|eten|ristorante|tapas|ramen|sushi|pop-?up dinner|supper club)\b/],
  ["singles", /\b(dating|speed ?dating|singles?|first date|date night|date ideas?|meet new people|make friends|new friends|solo travel\w*|going out alone|go alone|citas|rencontres?|celibataires?|solteros?)\b/],
];

/** Topics a post names (title, excerpt and tags), in WEB_TOPICS order. */
export function topicsOf(p: Pick<ParsedPost, "title" | "excerpt" | "tags">, feedTopics: readonly string[] = []): WebTopic[] {
  const text = fold(`${p.title} ${p.excerpt} ${p.tags.join(" ")}`);
  const found = new Set<WebTopic>(feedTopics.filter((t): t is WebTopic => (WEB_TOPICS as readonly string[]).includes(t)));
  for (const [topic, re] of TOPIC_RULES) if (re.test(text)) found.add(topic);
  return WEB_TOPICS.filter((t) => found.has(t));
}

// Built-in drop rules. Kept general on purpose: the block list and moderation.blockedTerms carry the rest.
const ADULT = /\b(nsfw|xxx|porn\w*|onlyfans|fansly|nude\w*|naked|erotic\w*|fetish\w*|bdsm|kink\w*|escort\w*|sex ?work\w*|hookup\w*|hook-?up|camgirl\w*|strip ?club|stripper\w*|swinger\w*|lewd|horny|sexy)\b/;
const HATE = /\b(nazi\w*|white power|white pride|heil|kkk|14 ?88|ethnic cleansing|race war|go back to your country|subhuman|untermensch\w*)\b/;
const POLITICS = /\b(election\w*|elecciones|elections?|wahl(en|kampf)?|vote for|voting|ballot|president\w*|presidente|prime minister|minister\w*|parliament\w*|congress\w*|senat\w*|government|gobierno|regierung|governo|politic\w*|politique|politica|politik|democrat\w*|republican\w*|conservative party|labour party|left-wing|right-wing|trump|biden|putin|netanyahu|hamas|gaza|ukraine war|israel|palestin\w*|protest\w*|manifestacion|demonstration|strike action|tariff\w*|sanction\w*|military|army|missile\w*|troops|war crimes?)\b/;
const GOSSIP = /\b(gossip|rumou?rs?|tabloid\w*|cheating on|affair with|divorc\w*|break-?up|split from|dating rumou?rs?|leaked|scandal\w*|paparazzi|potin\w*|chisme\w*|klatsch)\b/;
const ADS = /\b(promo ?code|discount code|coupon\w*|use code|% ?off|\d+ ?% (off|discount)|buy now|order now|shop now|limited offer|sale ends|free shipping|giveaway|sponsored|affiliate|dm (me|us) (for|to)|link in bio|casino|betting|bet now|sportsbook|crypto\w*|bitcoin|forex|nft\w*|airdrop|loan\w*|make money|earn \$|get rich|followers for)\b/;

export type Verdict = { keep: true; topics: WebTopic[] } | { keep: false; reason: string };

/**
 * Decides whether a parsed post may be shown. `blockedWords` are staff words (WebBlock WORD plus
 * moderation.blockedTerms), `blockedHosts` web addresses (subdomains included), `blockedAuthors` profile links or
 * exact display names.
 */
export function judge(
  p: ParsedPost,
  feed: { topics: readonly string[]; requireTopic: boolean; language?: string },
  blocks: BlockLists = { words: [], hosts: [], authors: [] },
): Verdict {
  if (p.optedOut) return { keep: false, reason: "opted-out" };
  if (p.reply) return { keep: false, reason: "reply" };
  if (!p.title || p.title.length < 4) return { keep: false, reason: "no-title" };
  const text = fold(`${p.title} ${p.excerpt} ${p.tags.join(" ")}`);
  if (ADULT.test(text)) return { keep: false, reason: "adult" };
  if (HATE.test(text)) return { keep: false, reason: "hate" };
  if (ADS.test(text)) return { keep: false, reason: "advertising" };
  if ((p.hashtags ?? 0) > 8 || (text.match(/https?:\/\//g)?.length ?? 0) > 2) return { keep: false, reason: "spam" };
  if (POLITICS.test(text)) return { keep: false, reason: "politics" };
  if (GOSSIP.test(text)) return { keep: false, reason: "gossip" };
  const blocked = blockedBy(p, blocks);
  if (blocked) return { keep: false, reason: blocked };
  if (feed.language && p.language && !p.language.startsWith(feed.language)) return { keep: false, reason: "language" };
  const topics = topicsOf(p, feed.topics);
  // A hashtag feed's own topic counts only when the post itself also names one of ours: #festival alone also
  // collects film and book festivals, so feeds with requireTopic need a match in the post.
  if (feed.requireTopic && !topicsOf(p).length) return { keep: false, reason: "off-topic" };
  if (!topics.length) return { keep: false, reason: "off-topic" };
  return { keep: true, topics };
}

export type BlockLists = { words: string[]; hosts: string[]; authors: string[] };

/** Which staff block a post hits, if any. Also used to remove stored posts when staff add a block. */
export function blockedBy(
  p: Pick<ParsedPost, "url" | "authorUrl" | "author" | "title" | "excerpt"> & { tags?: string[] },
  blocks: BlockLists,
): "blocked-site" | "blocked-author" | "blocked-word" | null {
  if (isBlockedHost(p.url, blocks.hosts) || (p.authorUrl && isBlockedHost(p.authorUrl, blocks.hosts))) return "blocked-site";
  if (blocks.authors.some((a) => a && (a === p.authorUrl || a.toLowerCase() === p.author.toLowerCase()))) return "blocked-author";
  const tags = (p.tags ?? []).join(" ");
  if (blocks.words.length && !screenText(`${p.title}\n${p.excerpt}\n${tags}`, blocks.words).ok) return "blocked-word";
  return null;
}

export function isBlockedHost(url: string, hosts: readonly string[]): boolean {
  const host = hostOf(url);
  return !!host && hosts.some((d) => d && (host === d || host.endsWith("." + d)));
}

// ── cities ──
export const CITY_MIN_POPULATION = 250_000;
export type CityRow = { id: string; name: string; asciiName: string; population: number };
export type CityIndex = Map<string, string | null>; // folded name → city id (null when two cities share it)

/** City names that are also ordinary words or first names in the languages we read. */
const AMBIGUOUS = new Set(["nice", "split", "mobile", "reading", "bath", "sale", "male", "victoria", "florence", "aurora", "regina", "york", "paradise", "independence", "hamilton", "columbus", "kingston", "lincoln", "jackson", "madison", "memphis", "phoenix", "orange", "cork", "derby", "lima", "la paz", "santa ana", "san jose", "cordoba", "valencia", "leon", "merida", "santiago", "georgetown", "salem", "bari", "bat", "gent", "mons", "genk", "essen", "hof", "as", "of"]);

export function buildCityIndex(cities: CityRow[]): CityIndex {
  const index: CityIndex = new Map();
  for (const c of cities) {
    if (c.population < CITY_MIN_POPULATION) continue;
    for (const n of new Set([fold(c.name), fold(c.asciiName)])) {
      if (n.length < 3 || AMBIGUOUS.has(n)) continue;
      index.set(n, index.has(n) && index.get(n) !== c.id ? null : c.id);
    }
  }
  return index;
}

/** Ids of the cities a post clearly names: a capitalised whole-word mention, or a hashtag such as #berlin. */
export function citiesOf(p: Pick<ParsedPost, "title" | "excerpt" | "tags">, index: CityIndex, max = 3): string[] {
  const found: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && !found.includes(id) && found.length < max) found.push(id);
  };
  const tagSet = new Set(p.tags.map(fold));
  const text = `${p.title} ${p.excerpt}`;
  const folded = fold(text);
  for (const [name, id] of index) {
    if (!id) continue;
    if (tagSet.has(name.replace(/[\s'-]+/g, ""))) {
      add(id);
      continue;
    }
    const at = wordIndex(folded, name);
    // The original text must start the name with a capital letter (Berlin, not "berlin wall" in running text).
    if (at >= 0 && /\p{Lu}/u.test(text.charAt(at))) add(id);
  }
  return found;
}

function wordIndex(hay: string, word: string): number {
  let from = 0;
  for (;;) {
    const i = hay.indexOf(word, from);
    if (i < 0) return -1;
    const before = i === 0 ? "" : hay.charAt(i - 1);
    const after = hay.charAt(i + word.length);
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return i;
    from = i + 1;
  }
}
