// "From around the web": parsing recorded examples (tests/fixtures/web-posts, anonymised), what is kept and
// dropped, topics, city matching and robots.txt. No database.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { authorName, canonicalUrl, parseFeed, parseLemmy, parseMastodon, plain } from "@/lib/web-posts/parse";
import { buildCityIndex, citiesOf, isBlockedHost, judge, topicsOf } from "@/lib/web-posts/filter";
import { parseFor, robotsAllows, robotsRules } from "@/lib/web-posts/import";
import { WEB_FEED_SEEDS } from "@/lib/web-posts/sources";

const fixture = (name: string) => readFileSync(`tests/fixtures/web-posts/${name}`, "utf8");
const hashtagFeed = { topics: ["concerts"], requireTopic: true };

describe("Mastodon hashtag timeline", () => {
  const posts = parseMastodon(JSON.parse(fixture("mastodon-tag.json")));
  const byId = (id: string) => posts.find((p) => p.externalId === id)!;

  it("keeps public posts of people who allow discovery, with name, link and date only", () => {
    const p = byId("11001");
    expect(p).toMatchObject({
      url: "https://example.social/@person1/11001",
      author: "Example Person 1",
      authorUrl: "https://example.social/@person1",
      language: "en",
      tags: ["livemusic"],
      optedOut: false,
      reply: false,
    });
    expect(p.title).toBe("Great gig tonight at a small club in Berlin, the band played for two hours.");
    expect(p.excerpt).not.toContain("#");
    expect(judge(p, hashtagFeed)).toEqual({ keep: true, topics: ["concerts"] });
  });

  it("respects each author's choices and skips boosts", () => {
    expect(posts.find((p) => p.externalId === "11008")).toBeUndefined(); // boost
    for (const id of ["11003", "11004", "11005", "11006", "110011"]) expect(judge(byId(id), hashtagFeed)).toEqual({ keep: false, reason: "opted-out" });
    expect(judge(byId("11007"), hashtagFeed)).toEqual({ keep: false, reason: "reply" });
  });

  it("drops politics, advertising and hashtag spam", () => {
    expect(judge(byId("11009"), hashtagFeed)).toEqual({ keep: false, reason: "politics" });
    expect(judge(byId("110010"), hashtagFeed)).toEqual({ keep: false, reason: "advertising" });
    expect(judge(byId("110012"), hashtagFeed)).toEqual({ keep: false, reason: "spam" });
  });

  it("reads JSON through the kind switch", () => {
    expect(parseFor("MASTODON_TAG", fixture("mastodon-tag.json")).length).toBe(11);
  });
});

describe("Lemmy post list", () => {
  const posts = parseLemmy(JSON.parse(fixture("lemmy-posts.json")));
  it("links the post on its server and keeps markdown out of the excerpt", () => {
    expect(posts[0]).toMatchObject({ url: "https://lemmy.world/post/7001", title: "Concert in Manila this Saturday, anyone going?", author: "member1", excerpt: "Tickets at the venue site.", optedOut: false });
    expect(judge(posts[0]!, { topics: ["concerts"], requireTopic: false })).toEqual({ keep: true, topics: ["concerts"] });
  });
  it("marks NSFW, bot and removed posts", () => {
    expect(posts.slice(2).map((p) => p.optedOut)).toEqual([true, true, true]);
  });
});

describe("RSS and Atom", () => {
  it("The Conversation (Atom): summary as excerpt, the author's name without job title", () => {
    const posts = parseFeed(fixture("conversation.atom"));
    expect(posts.length).toBe(3);
    expect(posts[0]).toMatchObject({
      title: expect.stringContaining("Detroit said goodbye to 3 electronic music pioneers"),
      author: expect.stringMatching(/^Example Author, .+/),
      language: "en",
    });
    expect(posts[0]!.url).toMatch(/^https:\/\/theconversation\.com\/detroit-said-goodbye/);
    expect(posts[0]!.excerpt).toContain("originate techno");
    expect(judge(posts[0]!, { topics: [], requireTopic: true })).toMatchObject({ keep: true, topics: ["nightlife"] });
  });
  it("Global Voices (RSS): the feed summary, never the full text; editorial categories are not spam", () => {
    const posts = parseFeed(fixture("globalvoices.rss"));
    expect(posts.length).toBe(2);
    expect(posts[0]!.author).toBe("Example Writer");
    expect(posts[0]!.excerpt).not.toContain("Full article text");
    expect(posts[0]!.tags.length).toBeGreaterThan(5);
    const v = judge(posts[0]!, { topics: [], requireTopic: true });
    expect(v.keep || (!v.keep && v.reason === "off-topic")).toBe(true);
  });
  it("never keeps an e-mail address as the author", () => {
    expect(authorName("editor@example.org (Jane Doe)")).toBe("Jane Doe");
    expect(authorName("editor@example.org")).toBe("");
    expect(authorName("Jane Doe, Professor of Music, Example University")).toBe("Jane Doe");
  });
  it("ignores documents that are not feeds", () => {
    expect(parseFeed("<html><body>nope</body></html>")).toEqual([]);
  });
});

describe("rules", () => {
  const base = { externalId: "1", url: "https://example.org/a", excerpt: "", author: "A", authorUrl: "", language: "en", publishedAt: new Date(), tags: [] as string[] };
  const post = (title: string, extra: Partial<typeof base> = {}) => ({ ...base, title, ...extra });
  const feed = { topics: [], requireTopic: true };

  it("finds topics in several languages", () => {
    expect(topicsOf(post("Konzert heute Abend im Park"))).toEqual(["concerts"]);
    expect(topicsOf(post("Fiesta de música electrónica"))).toEqual(["nightlife"]);
    expect(topicsOf(post("Street food market and salsa night"))).toEqual(["theatre", "food-drink"]);
    expect(topicsOf(post("Speed dating for over 30s"))).toEqual(["singles"]);
  });
  it("drops 18+ content, hate and gossip, but not a plain age limit", () => {
    expect(judge(post("NSFW party pics"), feed)).toMatchObject({ reason: "adult" });
    expect(judge(post("White power concert"), feed)).toMatchObject({ reason: "hate" });
    expect(judge(post("Singer caught cheating on her husband at the concert"), feed)).toMatchObject({ reason: "gossip" });
    expect(judge(post("Techno party, 18+ only, doors at 11"), feed)).toMatchObject({ keep: true });
  });
  it("drops what staff blocked: words, sites (subdomains too) and authors", () => {
    const blocks = { words: ["badword"], hosts: ["spam.example"], authors: ["https://example.social/@pest"] };
    expect(judge(post("Concert with badword"), feed, blocks)).toMatchObject({ reason: "blocked-word" });
    expect(judge(post("Concert tonight", { url: "https://www.spam.example/x" }), feed, blocks)).toMatchObject({ reason: "blocked-site" });
    expect(judge(post("Concert tonight", { authorUrl: "https://example.social/@pest" }), feed, blocks)).toMatchObject({ reason: "blocked-author" });
    expect(isBlockedHost("https://notspam.example/x", ["spam.example"])).toBe(false);
  });
  it("needs a topic in the post itself when the feed asks for it", () => {
    expect(judge(post("A book about gardening"), { topics: ["festivals"], requireTopic: true })).toMatchObject({ reason: "off-topic" });
    expect(judge(post("A book about gardening"), { topics: ["festivals"], requireTopic: false })).toMatchObject({ keep: true, topics: ["festivals"] });
  });
  it("keeps to the feed's language when it has one", () => {
    expect(judge(post("Konzert heute", { language: "de" }), { topics: [], requireTopic: true, language: "en" })).toMatchObject({ reason: "language" });
  });
});

describe("cities", () => {
  const index = buildCityIndex([
    { id: "ber", name: "Berlin", asciiName: "Berlin", population: 3_600_000 },
    { id: "lis", name: "Lisboa", asciiName: "Lisboa", population: 500_000 },
    { id: "sp", name: "São Paulo", asciiName: "Sao Paulo", population: 12_000_000 },
    { id: "nice", name: "Nice", asciiName: "Nice", population: 340_000 },
    { id: "v1", name: "Valencia", asciiName: "Valencia", population: 800_000 },
    { id: "tiny", name: "Smallton", asciiName: "Smallton", population: 5_000 },
  ]);
  const post = (title: string, tags: string[] = []) => ({ title, excerpt: "", tags });

  it("matches a capitalised whole word or a hashtag", () => {
    expect(citiesOf(post("Great gig in Berlin tonight"), index)).toEqual(["ber"]);
    expect(citiesOf(post("Live samba em São Paulo"), index)).toEqual(["sp"]);
    expect(citiesOf(post("Jazz night", ["lisboa"]), index)).toEqual(["lis"]);
    expect(citiesOf(post("Jazz night", ["saopaulo"]), index)).toEqual(["sp"]);
  });
  it("skips lower-case mentions, parts of words, common words and small towns", () => {
    expect(citiesOf(post("the berlin wall of sound"), index)).toEqual([]);
    expect(citiesOf(post("Berliner Weisse tasting"), index)).toEqual([]);
    expect(citiesOf(post("A Nice party"), index)).toEqual([]);
    expect(citiesOf(post("Valencia orange market"), index)).toEqual([]);
    expect(citiesOf(post("Concert in Smallton"), index)).toEqual([]);
  });
});

describe("robots.txt", () => {
  const text = "User-agent: *\nDisallow: /private/\nAllow: /private/open\nDisallow: /*.atom$\n\nUser-agent: BadBot\nDisallow: /\n";
  it("follows the * group, longest rule first, with wildcards", () => {
    const rules = robotsRules(text);
    expect(robotsAllows(rules, "/api/v1/timelines/tag/livemusic")).toBe(true);
    expect(robotsAllows(rules, "/private/x")).toBe(false);
    expect(robotsAllows(rules, "/private/open/1")).toBe(true);
    expect(robotsAllows(rules, "/feed.atom")).toBe(false);
  });
  it("uses a group written for our reader when there is one", () => {
    expect(robotsAllows(robotsRules("User-agent: *\nAllow: /\n\nUser-agent: MeetDateParty-Reader\nDisallow: /\n"), "/x")).toBe(false);
  });
});

describe("seed feeds", () => {
  it("each has a licence, a credit line and the terms page that was read, and unique keys", () => {
    for (const s of WEB_FEED_SEEDS) {
      expect(s.license && s.attribution && s.termsUrl.startsWith("https://")).toBeTruthy();
      expect(canonicalUrl(s.url)).not.toBeNull();
    }
    expect(new Set(WEB_FEED_SEEDS.map((s) => s.key)).size).toBe(WEB_FEED_SEEDS.length);
  });
  it("reads mastodon.online hashtags with its own terms page, credit and topics", () => {
    const online = WEB_FEED_SEEDS.filter((s) => s.key.startsWith("mastodon:mastodon.online:"));
    expect(online.length).toBeGreaterThan(0);
    for (const s of online) {
      expect(s.url).toMatch(/^https:\/\/mastodon\.online\/api\/v1\/timelines\/tag\//);
      expect(s.termsUrl).toBe("https://mastodon.online/terms");
      expect(s.name).toContain("mastodon.online");
      expect(s.topics?.length).toBeGreaterThan(0);
      expect(s.requireTopic).toBe(true);
    }
  });
});

describe("helpers", () => {
  it("canonical links drop tracking and fragments", () => {
    expect(canonicalUrl("https://Example.org/a/?utm_source=x&id=2#top")).toBe("https://example.org/a?id=2");
    expect(canonicalUrl("javascript:alert(1)")).toBeNull();
  });
  it("excerpts are short plain text", () => {
    const long = "<p>" + "word ".repeat(200) + "</p>";
    expect(plain(long).length).toBeLessThanOrEqual(280);
    expect(plain(long).endsWith("…")).toBe(true);
    expect(plain("<script>x()</script><b>Hi</b> &amp; bye")).toBe("Hi & bye");
  });
});

describe("seeds and the block list", () => {
  it("starts every checked feed switched on", () => {
    expect(WEB_FEED_SEEDS.filter((s) => s.enabled === false)).toEqual([]);
  });
  it("credits every author of The Conversation with their institution, other feeds by name only", async () => {
    const { parseFeed } = await import("@/lib/web-posts/parse");
    const entry = (host: string) => `<feed><entry><id>1</id><published>2027-01-01T10:00:00Z</published>
      <link rel="alternate" type="text/html" href="https://${host}/a-1"/><title>T</title><summary>S</summary>
      <author><name>Ana One, Lecturer in Music, University of X</name></author>
      <author><name>Ben Two, Professor, Y College</name></author></entry></feed>`;
    expect(parseFeed(entry("theconversation.com"))[0]!.author).toBe("Ana One, Lecturer in Music, University of X; Ben Two, Professor, Y College");
    expect(parseFeed(entry("example.org"))[0]!.author).toBe("Ana One");
  });
  it("stores blocks in one form", async () => {
    const { normaliseBlock } = await import("@/lib/admin/web-posts");
    expect(normaliseBlock("DOMAIN", "https://www.Spam.example/path")).toBe("spam.example");
    expect(normaliseBlock("DOMAIN", "spam.example")).toBe("spam.example");
    expect(() => normaliseBlock("DOMAIN", "nodot")).toThrow();
    expect(normaliseBlock("WORD", " BadWord ")).toBe("badword");
    expect(normaliseBlock("AUTHOR", "https://example.social/@pest")).toBe("https://example.social/@pest");
  });
  it("blockedBy names the block a stored post hits", async () => {
    const { blockedBy } = await import("@/lib/web-posts/filter");
    const row = { url: "https://a.example/x", authorUrl: "https://s.example/@p", author: "P", title: "Concert", excerpt: "" };
    expect(blockedBy(row, { words: [], hosts: ["a.example"], authors: [] })).toBe("blocked-site");
    expect(blockedBy(row, { words: [], hosts: [], authors: ["p"] })).toBe("blocked-author");
    expect(blockedBy(row, { words: ["concert"], hosts: [], authors: [] })).toBe("blocked-word");
    expect(blockedBy(row, { words: [], hosts: [], authors: [] })).toBeNull();
  });
});
