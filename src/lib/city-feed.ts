// Public city feeds outside our own pages:
//   - /calendar/<city>.ics and /calendar/<city>/<topic>.ics: a calendar people subscribe to (next 60 days, at most
//     250 events), app/calendar/[...parts]/route.ts;
//   - /embed/<city>: the "This week in <city>" widget other websites put in an iframe (next 7 days, at most 8
//     events, plain HTML, no script, no cookie, no tracking), app/embed/[city]/route.ts.
// Both list only events that may be reused (lib/reuse.ts: created here, or a source whose licence allows it) at a
// real place, and carry each source's credit line. Share-alike sources (ODbL, CC BY-SA) stay out of the calendar
// files, which are a copy of the data (lib/reuse.ts shareAlike). Results are kept in memory for 30 minutes and the
// responses are cacheable by browsers and Cloudflare, so a popular feed costs one small query every half hour.
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { isAllDay } from "@/lib/all-day";
import { buildCalendar, type IcsEvent } from "@/lib/discovery/events-ics";
import { safeTimezone } from "@/lib/discovery/events-dates";
import { topicWhere } from "@/lib/event-archive";
import { physicalPublicEventWhere, reusableEventWhere, reusableSources, shareAlike, type ReusableSource } from "@/lib/reuse";
import { SITE_NAME, absUrl } from "@/lib/seo";
import { topicBySlug, type Topic } from "@/lib/things-to-do";
import { memoPublic } from "@/lib/ttl-cache";

export const CALENDAR_DAYS = 60;
export const CALENDAR_MAX = 250;
export const WIDGET_DAYS = 7;
export const WIDGET_MAX = 8;
const DAY = 86_400_000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Browser and Cloudflare caching of both feeds: 1 hour in the browser, 6 hours at the edge, then stale for a day. */
export const FEED_CACHE = "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400";

export const calendarPath = (city: string, topic?: string | null) => `/calendar/${city}${topic ? `/${topic}` : ""}.ics`;
export const embedPath = (city: string) => `/embed/${city}`;

/** ["berlin.ics"] or ["berlin", "concerts.ics"] → slugs; anything else → null. */
export function parseCalendarPath(parts: string[]): { city: string; topic: string | null } | null {
  if (parts.length < 1 || parts.length > 2) return null;
  const last = parts[parts.length - 1];
  if (!last.endsWith(".ics")) return null;
  const names = [...parts.slice(0, -1), last.slice(0, -4)].map((p) => p.toLowerCase());
  if (!names.every((p) => SLUG.test(p))) return null;
  return { city: names[0], topic: names[1] ?? null };
}

type FeedCity = { id: string; slug: string; name: string; timezone: string };
const feedSelect = {
  id: true, slug: true, title: true, startsAt: true, endsAt: true, timezone: true, updatedAt: true, tags: true,
  sourceKey: true, status: true, calendarSequence: true, venueName: true, address: true, attribution: true,
  venue: { select: { name: true } },
} as const;
export type FeedRow = {
  id: string; slug: string; title: string; startsAt: Date; endsAt: Date | null; timezone: string; updatedAt: Date;
  tags: string[]; sourceKey: string | null; status: string; calendarSequence: number; venueName: string;
  address: string; attribution: string; venue: { name: string } | null;
};

async function loadCity(slug: string): Promise<FeedCity | null> {
  if (!SLUG.test(slug)) return null;
  return db.city.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, timezone: true } });
}

async function loadRows(city: FeedCity, topic: Topic | null, days: number, take: number, now: Date, copy: boolean) {
  // `copy`: the result is a copy of the data (a calendar file), so share-alike sources are left out.
  const sources = (await reusableSources()).filter((s) => !copy || !shareAlike(s.license));
  const rows: FeedRow[] = await db.event.findMany({
    where: {
      AND: [
        physicalPublicEventWhere(now),
        reusableEventWhere(sources.map((s) => s.key)),
        { cityId: city.id, startsAt: { lt: new Date(+now + days * DAY) } },
        // Exhibitions and markets that run for weeks would fill the list and block whole days in a calendar.
        { schedule: { longRunning: false } },
        topic ? topicWhere(topic) : {},
      ],
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take,
    select: feedSelect,
  });
  return { rows, sources: new Map(sources.map((s) => [s.key, s])) };
}

/** The credit line a source's licence asks for, or the listing's own. */
export function creditFor(row: Pick<FeedRow, "sourceKey" | "attribution">, sources: Map<string, ReusableSource>): string {
  if (row.attribution.trim()) return row.attribution.trim();
  const s = row.sourceKey ? sources.get(row.sourceKey) : undefined;
  if (!s) return "";
  return s.attribution.trim() || [s.name, s.license].filter(Boolean).join(", ");
}

const placeOf = (r: FeedRow) => (r.venue?.name || r.venueName || "").trim();

/** Calendar entries: title, time, place and the link back; the description carries the credit line. */
export function toIcsEvents(rows: FeedRow[], cityName: string, sources: Map<string, ReusableSource>): IcsEvent[] {
  return rows.map((r) => {
    const url = absUrl(`/events/${r.slug}`);
    const credit = creditFor(r, sources);
    const place = placeOf(r);
    return {
      id: r.id,
      title: r.title,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      timezone: r.timezone,
      allDay: isAllDay(r),
      updatedAt: r.updatedAt,
      status: r.status,
      sequence: r.calendarSequence,
      recurrence: "",
      location: [place, r.address && r.address !== place ? r.address : "", cityName].filter(Boolean).join(", "),
      url,
      description: [`Details and tickets: ${url}`, credit ? `Listing: ${credit}` : ""].filter(Boolean).join("\n"),
    };
  });
}

export type CalendarFeed = { text: string; etag: string; count: number };
const etagOf = (text: string) => `"${createHash("sha1").update(text).digest("base64url")}"`;

const calendarCache = memoPublic(async (key: string): Promise<CalendarFeed | null> => {
  const [slug, topicSlug] = key.split("|");
  const topic = topicSlug ? topicBySlug(topicSlug) : null;
  if (topicSlug && !topic) return null;
  const city = await loadCity(slug);
  if (!city) return null;
  const { rows, sources } = await loadRows(city, topic, CALENDAR_DAYS, CALENDAR_MAX, new Date(), true);
  const name = topic ? `${topic.label} in ${city.name}` : `Events in ${city.name}`;
  const text = buildCalendar(toIcsEvents(rows, city.name, sources), {
    name: `${name} · ${SITE_NAME}`,
    description: `Public events in ${city.name} for the next ${CALENDAR_DAYS} days, from ${absUrl(`/cities/${city.slug}`)}`,
    refreshHours: 12,
  });
  return { text, etag: etagOf(text), count: rows.length };
}, 30 * 60_000, 300);

/** The calendar of a city (and topic), or null for an unknown city or topic. */
export const cityCalendar = (city: string, topic: string | null) => calendarCache(`${city}|${topic ?? ""}`);

// ── widget ──
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function widgetWhen(r: Pick<FeedRow, "startsAt" | "endsAt" | "timezone" | "tags" | "sourceKey">, fallbackZone: string) {
  const timeZone = safeTimezone(r.timezone || fallbackZone);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(r.startsAt);
  if (isAllDay(r)) return day;
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(r.startsAt);
  return `${day}, ${time}`;
}

/** The widget page: self-contained HTML, inline styles only (the colours of app/tokens.css), links open in a new tab. */
export function widgetHtml(city: { slug: string; name: string; timezone: string }, rows: FeedRow[], sources: Map<string, ReusableSource>) {
  const more = absUrl(`/cities/${city.slug}`);
  const credits = [...new Set(rows.map((r) => creditFor(r, sources)).filter(Boolean))];
  const items = rows
    .map((r) => {
      const place = placeOf(r);
      return `<li><a href="${esc(absUrl(`/events/${r.slug}`))}" target="_blank" rel="noopener">${esc(r.title)}</a><span>${esc(widgetWhen(r, city.timezone))}${place ? ` · ${esc(place)}` : ""}</span></li>`;
    })
    .join("");
  const title = `This week in ${city.name}`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--t:#080809;--m:#65686c;--l:#0064d1;--b:#ffffff;--d:#e2e5e9}
@media (prefers-color-scheme:dark){:root{--t:#e2e5e9;--m:#b0b3b8;--l:#5aa7ff;--b:#252728;--d:#3a3b3c}}
*{box-sizing:border-box}body{margin:0;padding:12px 14px;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--t);background:var(--b)}
h1{margin:0 0 8px;font-size:16px}ul{margin:0;padding:0;list-style:none}li{padding:7px 0;border-top:1px solid var(--d)}
li a{display:block;color:var(--t);font-weight:600;text-decoration:none;overflow-wrap:anywhere}li a:hover{text-decoration:underline}
li span{display:block;color:var(--m);font-size:13px}p{margin:8px 0 0;color:var(--m);font-size:12px}p a{color:var(--l)}
</style></head><body>
<h1>${esc(title)}</h1>
${rows.length ? `<ul>${items}</ul>` : `<p>No public events listed for the next ${WIDGET_DAYS} days yet.</p>`}
<p><a href="${esc(more)}" target="_blank" rel="noopener">More in ${esc(city.name)} on ${esc(SITE_NAME)}</a></p>
${credits.length ? `<p>Listings: ${credits.map(esc).join(" · ")}</p>` : ""}
</body></html>
`;
}

export type WidgetPage = { html: string; etag: string };
const widgetCache = memoPublic(async (slug: string): Promise<WidgetPage | null> => {
  const city = await loadCity(slug);
  if (!city) return null;
  const { rows, sources } = await loadRows(city, null, WIDGET_DAYS, WIDGET_MAX, new Date(), false);
  const html = widgetHtml(city, rows, sources);
  return { html, etag: etagOf(html) };
}, 30 * 60_000, 300);

export const cityWidget = (city: string) => widgetCache(city.toLowerCase());

/** The iframe code people copy from a city page. */
export const widgetCode = (city: { slug: string; name: string }) =>
  `<iframe src="${absUrl(embedPath(city.slug))}" title="This week in ${esc(city.name)}" width="340" height="460" style="border:0;max-width:100%" loading="lazy"></iframe>`;

/** Shared response logic: 304 when the client already has this version. */
export function feedResponse(req: Request, body: string, etag: string, headers: Record<string, string>) {
  const common = { ETag: etag, "Cache-Control": FEED_CACHE, "X-Robots-Tag": "noindex", ...headers };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: common });
  return new Response(req.method === "HEAD" ? null : body, { headers: common });
}
