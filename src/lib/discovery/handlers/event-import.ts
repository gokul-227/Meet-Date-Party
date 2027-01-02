// Organisers list many events themselves, without staff (/events/import):
//   POST event-import/preview           {url | text, city, category}  -> rows to check before anything is published
//   POST event-import/events            {city, organizerId|newOrganizer, isAdult, rows[]}  -> publishes the checked rows
//   GET  event-import/feeds             calendars the member connected
//   POST event-import/feeds             {url, city, category, ...}  -> connects a calendar and imports it at once
//   POST event-import/feeds/:id/sync|pause|resume|remove
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { assert, audit, HttpError, rateLimit } from "@/lib/security";
import { PublicFetchError, publicText, publicUrl } from "@/lib/public-fetch";
import { icalToNormalized } from "@/lib/aggregation/connectors/ical";
import { parseIcal } from "@/lib/aggregation/connectors/ical-parser";
import { activeJob, createJob, jsonLog, MEMBER_FEED_MAX, runJob, withSourceLock } from "@/lib/aggregation/pipeline";
import { setting } from "@/lib/platform-settings";
import { assertAllowedText } from "../admin-moderation";
import { isAdminUser, notifyAdmins } from "../events-data";
import { submissionStatus, validRrule } from "../events-rules";
import { parsePrice, tableRows } from "../event-table";
import { body, httpUrl, idSchema, ok, signedIn, slugify, type Ctx, type Handler } from "../http";
import { EVENT_CATEGORY_SLUGS, type EventCategory } from "../taxonomy";
import { eventData, eventInput, resolveRefs } from "./events";

const MAX_ROWS = 200;
const MAX_FEEDS = 5;
const MAX_TEXT = 1_000_000;

const category = z.enum(EVENT_CATEGORY_SLUGS);
const newOrganizer = z.object({ name: z.string().trim().min(2).max(100) }).nullable().optional();
const previewInput = z.object({ url: z.string().trim().max(2000).optional(), text: z.string().max(MAX_TEXT).optional(), city: z.string().min(1).max(120), category });
const rowInput = z.object({
  title: z.string().trim().max(300), startsAt: z.string().max(40), endsAt: z.string().max(40).nullable().default(null),
  venueName: z.string().trim().max(300).default(""), address: z.string().trim().max(400).default(""), category,
  price: z.string().max(60).default(""), ticketUrl: z.string().max(2000).default(""), description: z.string().max(8000).default(""), recurrence: z.string().max(1000).default(""),
});
export type ImportRow = z.infer<typeof rowInput>;
const publishInput = z.object({ city: z.string().min(1).max(120), organizerId: idSchema.nullable().optional(), newOrganizer, isAdult: z.boolean().default(false), rights: z.literal(true), rows: z.array(rowInput).min(1).max(MAX_ROWS) });
const feedInput = z.object({ url: z.string().trim().min(4).max(2000), name: z.string().trim().max(100).default(""), city: z.string().min(1).max(120), category, organizerId: idSchema.nullable().optional(), newOrganizer, isAdult: z.boolean().default(false), rights: z.literal(true) });

/** Why a row cannot be published, in words the organiser can act on. Empty = fine. */
export function rowProblem(r: ImportRow, now = Date.now()): string {
  if (r.title.length < 3) return "Add a title (at least 3 letters).";
  if (r.title.length > 140) return "The title is longer than 140 letters.";
  const start = Date.parse(r.startsAt);
  if (!r.startsAt || Number.isNaN(start)) return "Add a start date and time, for example 2027-02-14 20:00.";
  if (!r.recurrence && start < now - 86_400_000) return "This date is in the past.";
  if (start > now + 730 * 86_400_000) return "This date is more than two years away.";
  if (r.endsAt && !(Date.parse(r.endsAt) > start)) return "The end must be after the start.";
  if (!httpUrl.safeParse(r.ticketUrl).success) return "The ticket link must start with https://.";
  if (!validRrule(r.recurrence.toUpperCase())) return "We cannot read how this event repeats.";
  return "";
}

const cityOf = async (slug: string) => {
  const city = await db.city.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, timezone: true } });
  assert(city, 400, "Choose a city first.");
  return city;
};

async function readCalendar(url: string) {
  try {
    const r = await publicText(url, { accept: "text/calendar, text/csv, text/plain;q=0.8" });
    return r;
  } catch (e) {
    if (e instanceof PublicFetchError) throw new HttpError(400, e.message);
    throw e;
  }
}

/** Calendar file or table -> rows, each with its problem if it has one. Past and cancelled entries are left out. */
export function toRows(text: string, tz: string, citySlug: string, fallback: EventCategory, now = new Date()) {
  const isCalendar = /BEGIN:VCALENDAR/i.test(text.slice(0, 2000));
  let rows: ImportRow[];
  let found: number;
  if (isCalendar) {
    const { events } = parseIcal(text, tz);
    found = events.length;
    rows = events.flatMap((ev) => {
      const n = icalToNormalized(ev, { citySlug, category: fallback, now });
      return n ? [{ title: n.title, startsAt: n.startsAt.toISOString(), endsAt: n.endsAt?.toISOString() ?? null, venueName: n.venueName, address: n.address, category: fallback, price: "", ticketUrl: n.externalUrl, description: n.description, recurrence: n.recurrence }] : [];
    });
  } else {
    if (/^\s*</.test(text)) throw new HttpError(400, "This link opens a web page, not a calendar. Look for “Subscribe”, “iCal” or “Export” on your calendar and copy that link.");
    let table;
    try {
      table = tableRows(text, tz);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    found = table.length;
    rows = table.map((r) => ({ title: r.title.slice(0, 300), startsAt: r.startsAt?.toISOString() ?? "", endsAt: r.endsAt?.toISOString() ?? null, venueName: r.venueName.slice(0, 300), address: r.address.slice(0, 400), category: (r.category || fallback) as EventCategory, price: r.price.slice(0, 60), ticketUrl: r.ticketUrl.slice(0, 2000), description: r.description.slice(0, 8000), recurrence: "" }));
  }
  rows.sort((a, b) => (a.startsAt || "0").localeCompare(b.startsAt || "0"));
  return { kind: isCalendar ? ("calendar" as const) : ("table" as const), found, rows: rows.map((r) => ({ ...r, problem: rowProblem(r, now.getTime()) })) };
}

async function preview(ctx: Ctx) {
  const u = signedIn(ctx);
  await rateLimit(`event-import-preview:${u.id}`, 30, 3600);
  const input = await body(ctx.req, previewInput, MAX_TEXT * 2);
  assert(input.url || input.text?.trim(), 400, "Paste a calendar link or choose a file.");
  const city = await cityOf(input.city);
  const text = input.url ? (await readCalendar(input.url)).text : input.text!;
  const r = toRows(text, city.timezone, city.slug, input.category);
  assert(r.rows.length, 400, r.found ? "All events in this calendar are in the past." : "We found no events in it.");
  return ok({ kind: r.kind, total: r.rows.length, left: r.found - r.rows.length, timezone: city.timezone, rows: r.rows.slice(0, MAX_ROWS) });
}

async function publish(ctx: Ctx) {
  const u = signedIn(ctx);
  const input = await body(ctx.req, publishInput, MAX_TEXT * 2);
  const bad = input.rows.map((r, i) => [i, rowProblem(r)] as const).filter(([, p]) => p);
  if (bad.length) throw new HttpError(400, `Row ${bad[0][0] + 1}: ${bad[0][1]}`);
  for (const r of input.rows) await assertAllowedText(r.title, r.description, r.venueName);
  await rateLimit(`event-import:${u.id}`, 400, 86400, "You have added the maximum number of events for today. Try again tomorrow.", input.rows.length);
  const city = await cityOf(input.city);
  const reviewAll = await setting("events.requireReview", false);
  // The same file sent twice must not list everything twice.
  const mine = await db.event.findMany({ where: { createdById: u.id, cityId: city.id, status: { not: "CANCELED" }, startsAt: { in: input.rows.map((r) => new Date(r.startsAt)) } }, select: { title: true, startsAt: true } });
  const have = new Set(mine.map((e) => `${e.title}|${+e.startsAt}`));
  const parse = (r: ImportRow) => {
    const price = parsePrice(r.price);
    return eventInput.parse({ title: r.title, description: r.description, category: r.category, startsAt: r.startsAt, endsAt: r.endsAt, city: city.slug, timezone: city.timezone, venueName: r.venueName.slice(0, 140), address: r.address.slice(0, 300), ...price, ticketUrl: r.ticketUrl, recurrence: r.recurrence, isAdult: input.isAdult, organizerId: input.organizerId });
  };
  const parsed = input.rows.map(parse);
  const refs = await resolveRefs(u, { ...parsed[0], newOrganizer: input.newOrganizer ? { ...input.newOrganizer, bio: "", website: "" } : null });
  const data = [];
  for (const p of parsed) {
    const key = `${p.title}|${+p.startsAt}`;
    if (have.has(key)) continue;
    have.add(key);
    const d = eventData(p, refs);
    data.push({ ...d, slug: slugify(p.title), createdById: u.id, status: submissionStatus({ isAdult: d.isAdult, category: d.category, visibility: d.visibility }, isAdminUser(u), reviewAll) });
  }
  if (data.length) await db.event.createMany({ data });
  const pending = data.filter((d) => d.status === "PENDING_REVIEW").length;
  if (pending) await notifyAdmins("event.review", `${pending} imported events await review`, "/admin/moderation");
  await audit(u.id, "event.import", city.id, JSON.stringify({ created: data.length, pending }));
  // The new events themselves, so the organiser can open each one right away.
  const events = data.map((d) => ({ slug: d.slug, title: d.title, startsAt: d.startsAt, venueName: d.venueName, live: d.status === "PUBLISHED" }));
  return ok({ created: data.length, skipped: parsed.length - data.length, pending, events }, 201);
}

const feedSelect = { id: true, name: true, enabled: true, pausedByOwner: true, lastSyncAt: true, lastStatus: true, nextSyncAt: true, config: true, organizer: { select: { slug: true, name: true } } } as const;

async function feeds(userId: string) {
  const rows = await db.dataSource.findMany({ where: { ownerId: userId }, orderBy: { createdAt: "asc" }, select: { ...feedSelect, jobs: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, error: true, created: true, updated: true, unchanged: true, failed: true } }, _count: { select: { records: true } } } });
  const cities = await db.city.findMany({ where: { slug: { in: rows.map((r) => String((r.config as { citySlug?: string }).citySlug)) } }, select: { slug: true, name: true } });
  return rows.map(({ config, jobs, _count, ...r }) => {
    const c = config as { url: string; citySlug: string };
    return { ...r, url: c.url, city: cities.find((x) => x.slug === c.citySlug) ?? null, events: _count.records, job: jobs[0] ?? null };
  });
}

/** Runs the import in the background; the scheduler picks it up later if this process stops first. */
async function startSync(id: string, key: string, userId: string) {
  if (await activeJob(id)) throw new HttpError(409, "This calendar is being read right now.");
  const job = await createJob(id, {}, userId);
  void withSourceLock(key, () => runJob(job.id, jsonLog)).catch((e) => jsonLog("error", "member feed failed", { jobId: job.id, error: (e as Error).message }));
}

async function connect(ctx: Ctx) {
  const u = signedIn(ctx);
  await rateLimit(`event-feed:${u.id}`, 10, 86400);
  const input = await body(ctx.req, feedInput);
  const city = await cityOf(input.city);
  let url: URL;
  try {
    url = publicUrl(input.url);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
  const own = await db.dataSource.findMany({ where: { ownerId: u.id }, select: { config: true } });
  assert(own.length < MAX_FEEDS, 400, `You can connect up to ${MAX_FEEDS} calendars. Remove one first.`);
  assert(!own.some((f) => (f.config as { url?: string }).url === url.href), 409, "You already connected this calendar.");
  const { text } = await readCalendar(url.href);
  const r = toRows(text, city.timezone, city.slug, input.category);
  assert(r.kind === "calendar", 400, "Only calendar links can update themselves. Upload this file as a table instead.");
  const refs = await resolveRefs(u, eventInput.parse({ title: "Calendar", category: input.category, startsAt: new Date(), city: city.slug, organizerId: input.organizerId, newOrganizer: input.newOrganizer }));
  const name = input.name || /^X-WR-CALNAME:(.+)$/im.exec(text)?.[1]?.trim().slice(0, 100) || url.hostname;
  const feed = await db.dataSource.create({
    data: {
      key: `member:${randomUUID()}`, name, connector: "ical", entity: "EVENT", enabled: true, ownerId: u.id, organizerId: refs.organizerId,
      config: { url: url.href, citySlug: city.slug, category: input.category, horizonDays: 365, isAdult: input.isAdult }, license: "Published by the organiser", attribution: "",
      commercialUse: "ALLOWED", syncIntervalMinutes: 720, nextSyncAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  await audit(u.id, "event.feed.connect", feed.id, url.hostname);
  await notifyAdmins("event.feed", `A member connected a calendar with ${r.rows.length} events (${url.hostname})`, "/admin/sources");
  await startSync(feed.id, feed.key, u.id);
  return ok({ id: feed.id, name, events: Math.min(r.rows.length, MEMBER_FEED_MAX) }, 201);
}

async function feedAction(ctx: Ctx, id: string, action: string) {
  const u = signedIn(ctx);
  const feed = await db.dataSource.findFirst({ where: { id, ownerId: u.id } });
  assert(feed, 404, "Calendar not found.");
  if (action === "pause") {
    if (feed.enabled) await db.dataSource.update({ where: { id }, data: { enabled: false, pausedByOwner: true, nextSyncAt: null } });
  } else if (action === "remove") {
    const { events } = await body(ctx.req, z.object({ events: z.enum(["keep", "cancel"]) }));
    if (events === "cancel") {
      const records = await db.sourceRecord.findMany({ where: { sourceId: id, entityType: "EVENT" }, select: { entityId: true } });
      const upcoming = await db.event.findMany({ where: { id: { in: records.map((r) => r.entityId) }, createdById: u.id, startsAt: { gt: new Date() }, status: { in: ["PUBLISHED", "PENDING_REVIEW"] } }, select: { id: true, slug: true, title: true, rsvps: { select: { userId: true, status: true } } } });
      await db.event.updateMany({ where: { id: { in: upcoming.map((e) => e.id) } }, data: { status: "CANCELED" } });
      const told = upcoming.flatMap((e) => e.rsvps.filter((r) => !["CANCELED", "DECLINED"].includes(r.status) && r.userId !== u.id).map((r) => ({ userId: r.userId, type: "event.canceled", text: `${e.title} has been canceled.`.slice(0, 300), href: `/events/${e.slug}` })));
      if (told.length) await db.notification.createMany({ data: told });
    }
    await db.dataSource.delete({ where: { id } });
  } else {
    assert(feed.enabled || feed.pausedByOwner, 403, "Our team paused this calendar. Write to us if you think this is a mistake.");
    if (action === "sync") await rateLimit(`event-feed-sync:${u.id}`, 12, 3600);
    await db.dataSource.update({ where: { id }, data: { enabled: true, pausedByOwner: false, nextSyncAt: new Date(Date.now() + 10 * 60_000) } });
    await startSync(id, feed.key, u.id);
  }
  await audit(u.id, `event.feed.${action}`, id);
  return ok({ ok: true });
}

export const eventImportHandler: Handler = async (ctx) => {
  const [, a, b, c, more] = ctx.path;
  const GET = ctx.method === "GET";
  if (more) return null;
  if (a === "feeds" && !b) return GET ? ok({ items: await feeds(signedIn(ctx).id), max: MAX_FEEDS }) : connect(ctx);
  if (GET) return null;
  if (a === "preview" && !b) return preview(ctx);
  if (a === "events" && !b) return publish(ctx);
  if (a === "feeds" && b && ["sync", "pause", "resume", "remove"].includes(c ?? "")) return feedAction(ctx, idSchema.parse(b), c!);
  return null;
};
