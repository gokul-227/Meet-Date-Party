// "From around the web": turning what a source publishes into a short, attributed item. Pure functions, tested with
// recorded (anonymised) examples in tests/fixtures/web-posts. Per item we keep only a title, an excerpt of at most
// 280 characters, the author's display name and profile link as the source gives them, the original link, the date,
// the language and the tags. Never the full text, never images, never other people's names from the text.
import { createHash } from "node:crypto";
import { decodeEntities } from "@/lib/aggregation/text";

export const EXCERPT_MAX = 280;
export const TITLE_MAX = 200;
export const AUTHOR_MAX = 80;

export type ParsedPost = {
  /** The source's own id for the item (status id, post id, guid), used to notice deletions. */
  externalId: string;
  url: string;
  title: string;
  excerpt: string;
  author: string;
  authorUrl: string;
  language: string;
  publishedAt: Date;
  tags: string[];
  /** The author chose to be left out (bot, sensitive, opted out of discovery or search, NSFW): never stored. */
  optedOut?: boolean;
  /** A reply or conversation: chatter about people, not a post about going out. */
  reply?: boolean;
  /** Hashtags written in a social post (many hashtags = spam). Feed categories do not count. */
  hashtags?: number;
};

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$|igshid$|si$)/i;

/** http(s) only, lower-case host, no fragment, no tracking parameters, no trailing slash; null for anything else. */
export function canonicalUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".") || u.username || u.password) return null;
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hostname = u.hostname.toLowerCase();
  u.pathname = u.pathname.replace(/\/+$/, "") || "/";
  const out = u.toString();
  return u.pathname === "/" ? out.replace(`${u.host}/`, u.host) : out;
}

export const urlHash = (url: string) => createHash("sha256").update(url).digest("hex");

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

const unCdata = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");

/** Markup to one line of plain text, cut at a word to `max` characters with an ellipsis. */
export function plain(text: unknown, max = EXCERPT_MAX): string {
  if (typeof text !== "string" || !text) return "";
  const s = decodeEntities(
    unCdata(text)
      .replace(/<\s*(script|style|figure|figcaption)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
      .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    // ":haacknet:" and the like are pictures on the source site; here they would be code.
    .replace(/(^|\s):[a-z][\w-]{1,40}:(?=\s|$)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "") + "…";
}

function toDate(v: unknown): Date | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

const tagList = (tags: unknown[]): string[] => {
  const out: string[] = [];
  for (const t of tags) {
    const tag = String(t ?? "").trim().toLowerCase().replace(/^#/, "").slice(0, 40);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 12);
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/**
 * Mastodon /api/v1/timelines/tag/:tag. Respects each author's choices: only public posts; bots, sensitive posts
 * (content warning) and accounts that opted out of discovery (discoverable false), search indexing (indexable false)
 * or search engines (noindex true) are marked optedOut. Boosts are skipped (the original appears on its own), and
 * replies are marked as such. The first words of the post become the title; hashtags and links are left out of it.
 */
export function parseMastodon(payload: unknown): ParsedPost[] {
  if (!Array.isArray(payload)) return [];
  const out: ParsedPost[] = [];
  for (const raw of payload) {
    const row = obj(raw);
    if (row.reblog) continue;
    const acct = obj(row.account);
    const url = canonicalUrl(row.url) ?? canonicalUrl(row.uri);
    const publishedAt = toDate(row.created_at);
    if (!url || !publishedAt) continue;
    const html = str(row.content);
    // The readable text without hashtag and mention links and without bare URLs.
    const body = plain(
      html.replace(/<a[^>]*class="[^"]*(mention|hashtag)[^"]*"[^>]*>[\s\S]*?<\/a>/gi, " ").replace(/<a[^>]*>[\s\S]*?<\/a>/gi, " "),
      2000,
    ).replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
    const optedOut =
      row.visibility !== "public" ||
      row.sensitive === true ||
      !!str(row.spoiler_text) ||
      acct.bot === true ||
      acct.group === true ||
      acct.discoverable === false ||
      acct.indexable === false ||
      acct.noindex === true;
    out.push({
      externalId: str(row.id),
      url,
      title: plain(body, 100),
      excerpt: plain(body, EXCERPT_MAX),
      author: plain(str(acct.display_name) || str(acct.username), AUTHOR_MAX),
      authorUrl: canonicalUrl(acct.url) ?? "",
      language: str(row.language).slice(0, 8),
      publishedAt,
      tags: tagList((Array.isArray(row.tags) ? row.tags : []).map((t) => obj(t).name)),
      optedOut,
      reply: !!row.in_reply_to_id || /^@/.test(plain(html, 50)),
      hashtags: (html.match(/class="[^"]*hashtag/g) ?? []).length,
    });
  }
  return out;
}

/**
 * Lemmy /api/v3/post/list. NSFW, removed and deleted posts, and posts by bot or banned accounts are marked optedOut.
 * The link is the post on its Lemmy server (where the discussion is), which links on to any outside article.
 */
export function parseLemmy(payload: unknown): ParsedPost[] {
  const posts = obj(payload).posts;
  if (!Array.isArray(posts)) return [];
  const out: ParsedPost[] = [];
  for (const raw of posts) {
    const view = obj(raw);
    const post = obj(view.post);
    const creator = obj(view.creator);
    const community = obj(view.community);
    const url = canonicalUrl(post.ap_id);
    const publishedAt = toDate(post.published);
    if (!url || !publishedAt) continue;
    const bodyText = plain(str(post.body).replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, ""), EXCERPT_MAX);
    out.push({
      externalId: str(post.id),
      url,
      title: plain(str(post.name), TITLE_MAX),
      excerpt: bodyText,
      author: plain(str(creator.display_name) || str(creator.name), AUTHOR_MAX),
      authorUrl: canonicalUrl(creator.actor_id) ?? "",
      language: "",
      publishedAt,
      tags: tagList([community.name]),
      optedOut:
        post.nsfw === true || community.nsfw === true || post.removed === true || post.deleted === true ||
        creator.bot_account === true || creator.banned === true || creator.deleted === true,
    });
  }
  return out;
}

/** RSS <author> is often "mail@example.org (Name)": keep the name only, never an e-mail address. */
export function authorName(raw: string): string {
  // "Name, Lecturer in History, University of X": the name only, not the job title or employer.
  const name = plain(raw, 200).split(/,\s/)[0]!.trim();
  if (!name.includes("@")) return plain(name, AUTHOR_MAX);
  const inBrackets = /\(([^()@]+)\)/.exec(plain(raw, 200))?.[1];
  return inBrackets ? plain(inBrackets, AUTHOR_MAX) : "";
}

/** Sites whose rules ask for every author with their institution, e.g. "Name, Lecturer in History, University of X". */
const FULL_CREDIT = /^https:\/\/theconversation\.com\//;
const CREDIT_MAX = 300;
function fullCredit(block: string): string {
  const names = [...block.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/gi)].map((m) => plain(unCdata(m[1]!), CREDIT_MAX));
  return plain(names.filter((n) => n && !n.includes("@")).join("; "), CREDIT_MAX);
}

function tag(block: string, names: string[]): string {
  for (const n of names) {
    const esc = n.replace(":", "\\:");
    const m = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc}>`, "i").exec(block);
    if (m) return unCdata(m[1]!).trim();
  }
  return "";
}

/** RSS 2.0 and Atom. The excerpt is the feed's own summary (description/summary), else the start of the content. */
export function parseFeed(xml: string): ParsedPost[] {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) return [];
  const lang = /<language>\s*([a-z]{2})/i.exec(xml)?.[1] ?? /<feed[^>]*xml:lang="([a-z]{2})/i.exec(xml)?.[1] ?? "";
  const out: ParsedPost[] = [];
  for (const m of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const b = m[2]!;
    const alternate = /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i.exec(b)?.[1] ?? /<link[^>]*href="([^"]+)"/i.exec(b)?.[1] ?? "";
    const url = canonicalUrl(decodeEntities(tag(b, ["link"]) || alternate));
    const publishedAt = toDate(tag(b, ["pubDate", "published", "dc:date", "updated"]));
    if (!url || !publishedAt) continue;
    const categories = [
      ...[...b.matchAll(/<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi)].map((c) => decodeEntities(unCdata(c[1]!))),
      ...[...b.matchAll(/<category[^>]*term="([^"]+)"/gi)].map((c) => decodeEntities(c[1]!)),
    ];
    const author = tag(b, ["dc:creator", "author"]);
    out.push({
      externalId: plain(tag(b, ["guid", "id"]), 300) || url,
      url,
      title: plain(tag(b, ["title"]), TITLE_MAX),
      excerpt: plain(tag(b, ["description", "summary"]) || tag(b, ["content:encoded", "content"]), EXCERPT_MAX),
      author: FULL_CREDIT.test(url) ? fullCredit(b) : authorName(/<name>([\s\S]*?)<\/name>/i.exec(author)?.[1] ?? author),
      authorUrl: "",
      language: lang.toLowerCase(),
      publishedAt,
      tags: tagList(categories),
    });
  }
  return out;
}
