// "All events in <city>" archive (SEO crawl path): /things-to-do/<city>/all[/<n>] and per topic
// /things-to-do/<city>/<topic>/all[/<n>]. Lists every indexable upcoming event (the same filter as the event sitemap,
// upcomingPublicEventWhere), oldest start first, ARCHIVE_PAGE_SIZE per page. Pages are self-canonical with no
// rel=prev/next (Google no longer uses them); every page of a city is linked from page 1, and page 1 from the home
// page, so each event is at most 3 clicks from home (scripts/seo-click-depth.ts proves it).
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { upcomingPublicEventWhere } from "@/lib/sitemap";
import { TOPICS, topicBySlug, type Topic } from "@/lib/things-to-do";

export const ARCHIVE_PAGE_SIZE = 100;

export const archiveHref = (citySlug: string, topic?: string | null, page = 1) =>
  `/things-to-do/${citySlug}${topic ? `/${topic}` : ""}/all${page > 1 ? `/${page}` : ""}`;

const topicWhere = (t: Topic): Prisma.EventWhereInput => ({
  ...(t.free ? { isFree: true } : {}),
  ...(t.categories ? { category: { in: t.categories } } : {}),
  ...(t.titleWords ? { AND: [{ OR: t.titleWords.map((w) => ({ title: { contains: w, mode: "insensitive" as const } })) }] } : {}),
});

const where = (cityId: string, topic: Topic | null, now: Date): Prisma.EventWhereInput => ({
  AND: [upcomingPublicEventWhere(now), { cityId }, topic ? topicWhere(topic) : {}],
});

/** Number of events and pages of a city (or city × topic) archive. */
export const archiveCount = cache(async (cityId: string, topicSlug: string | null) => {
  const t = topicSlug ? topicBySlug(topicSlug) : null;
  const total = await db.event.count({ where: where(cityId, t, new Date()) });
  return { total, pages: Math.max(1, Math.ceil(total / ARCHIVE_PAGE_SIZE)) };
});

export const archiveEvents = cache(async (cityId: string, topicSlug: string | null, page: number) => {
  const t = topicSlug ? topicBySlug(topicSlug) : null;
  const now = new Date();
  const base = where(cityId, t, now);
  const onNow: Prisma.EventWhereInput = { AND: [base, { startsAt: { lt: now }, endsAt: { gte: now } }] };
  const upcoming: Prisma.EventWhereInput = { AND: [base, { startsAt: { gte: now } }] };
  const offset = (page - 1) * ARCHIVE_PAGE_SIZE;
  const onNowCount = await db.event.count({ where: onNow });
  const skipOnNow = Math.min(offset, onNowCount);
  const takeOnNow = Math.max(0, Math.min(ARCHIVE_PAGE_SIZE, onNowCount - skipOnNow));
  const skipUpcoming = Math.max(0, offset - onNowCount);
  const takeUpcoming = ARCHIVE_PAGE_SIZE - takeOnNow;
  const select = {
    slug: true, title: true, startsAt: true, endsAt: true, timezone: true, status: true, isFree: true,
    venueName: true, venue: { select: { name: true, slug: true, adultOnly: true } },
  } satisfies Prisma.EventSelect;
  const [current, next] = await Promise.all([
    takeOnNow ? db.event.findMany({ where: onNow, orderBy: [{ startsAt: "asc" }, { id: "asc" }], skip: skipOnNow, take: takeOnNow, select }) : [],
    takeUpcoming ? db.event.findMany({ where: upcoming, orderBy: [{ startsAt: "asc" }, { id: "asc" }], skip: skipUpcoming, take: takeUpcoming, select }) : [],
  ]);
  return [...current, ...next];
});

/** Cities with at least one indexable upcoming event, busiest first (home and directory links to the archives). */
export const archiveCities = cache(async () => {
  const rows = await db.event.groupBy({ by: ["cityId"], where: upcomingPublicEventWhere(new Date()), _count: { _all: true } });
  const cities = await db.city.findMany({ where: { id: { in: rows.map((r) => r.cityId) } }, select: { id: true, slug: true, name: true } });
  const n = new Map(rows.map((r) => [r.cityId, r._count._all]));
  return cities.map((c) => ({ ...c, count: n.get(c.id) ?? 0 })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
});

/** Topic archives of a city that have at least `min` events (counted per topic, one query each). */
export async function archiveTopics(cityId: string, min = 3) {
  const now = new Date();
  const counts = await Promise.all(TOPICS.map((t) => db.event.count({ where: where(cityId, t, now) })));
  return TOPICS.map((t, i) => ({ topic: t, count: counts[i] })).filter((x) => x.count >= min);
}
