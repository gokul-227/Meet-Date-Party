// Reading "From around the web" for pages: newest first, only posts of switched-on feeds, never hidden ones, and
// optionally only those about a city or a topic. Results are kept in memory for two minutes per question, so a busy
// page costs one small indexed query every two minutes.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { memoPublic } from "@/lib/ttl-cache";
import { WEB_TOPICS, type WebTopic } from "./filter";
import { RETENTION_DAYS } from "./import";

export const PAGE_MAX = 30;

export type WebPostItem = {
  id: string;
  title: string;
  excerpt: string;
  author: string;
  authorUrl: string;
  url: string;
  language: string;
  publishedAt: string;
  topics: string[];
  source: { name: string; homepage: string; attribution: string; license: string; licenseUrl: string };
};

export const isWebTopic = (t: string | null | undefined): t is WebTopic => !!t && (WEB_TOPICS as readonly string[]).includes(t);

const select = {
  id: true, title: true, excerpt: true, author: true, authorUrl: true, url: true, language: true, publishedAt: true, topics: true,
  feed: { select: { name: true, homepage: true, attribution: true, license: true, licenseUrl: true } },
} as const;

export function visibleWhere(now = new Date(), before?: Date): Prisma.WebPostWhereInput {
  const since = new Date(+now - RETENTION_DAYS * 86_400_000);
  return { hidden: false, feed: { enabled: true }, publishedAt: before ? { gte: since, lt: before } : { gte: since } };
}

async function load(key: string): Promise<WebPostItem[]> {
  const [cityId, topic, before, take] = key.split("|");
  const where: Prisma.WebPostWhereInput = {
    ...visibleWhere(new Date(), before ? new Date(before) : undefined),
    ...(cityId ? { cityIds: { has: cityId } } : {}),
    ...(topic ? { topics: { has: topic } } : {}),
  };
  const rows = await db.webPost.findMany({ where, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], take: Number(take) || 10, select });
  return rows.map(({ feed, publishedAt, ...r }) => ({ ...r, publishedAt: publishedAt.toISOString(), source: feed }));
}
const cached = memoPublic(load, 2 * 60_000, 300);

/** Newest visible posts; `cityId` and `topic` narrow the list, `before` (ISO date) pages back. */
export async function listWebPosts(opts: { cityId?: string | null; topic?: string | null; before?: string | null; take?: number } = {}) {
  const take = Math.min(PAGE_MAX, Math.max(1, opts.take ?? 10));
  const before = opts.before && Number.isFinite(Date.parse(opts.before)) ? new Date(opts.before).toISOString() : "";
  const topic = isWebTopic(opts.topic) ? opts.topic : "";
  return cached([opts.cityId ?? "", topic, before, take].join("|"));
}

/** The text of a member post that links to an outside post (Discuss, Share with a community). */
export function linkPostBody(p: { title: string; url: string; feed: { name: string } }, note: string) {
  return [note.trim(), `${p.title}\nFrom ${p.feed.name}: ${p.url}`].filter(Boolean).join("\n\n");
}
