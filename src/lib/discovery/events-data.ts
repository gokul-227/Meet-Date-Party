import { isAllDay, timeNotGiven, longRunning } from "@/lib/all-day";
import { can } from "@/lib/admin/permissions";
// Shared DB helpers for the events and venues handlers (blocks, admin notifications, card shaping).
import { notifyAdminQueue } from "@/lib/slack";
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";

/** User IDs with a block in either direction with `userId`. */
export async function blockedIds(userId: string | undefined | null): Promise<string[]> {
  if (!userId) return [];
  const rows = await db.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return [...new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))];
}

export async function isBlockedPair(a: string | undefined | null, b: string | undefined | null) {
  if (!a || !b || a === b) return false;
  return (await db.userBlock.count({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] } })) > 0;
}

export async function notifyAdmins(type: string, text: string, href: string) {
  notifyAdminQueue(type, text, href);
  const admins = await db.user.findMany({ where: { role: "ADMIN", suspended: false }, select: { id: true }, take: 50 });
  // /admin is not served on the public host: staff notifications link to the admin host directly.
  const adminHref = href.startsWith("/admin") ? "https://" + (process.env.ADMIN_HOST || "admin.meet-date-party.com") + href : href;
  if (admins.length) await db.notification.createMany({ data: admins.map((a) => ({ userId: a.id, type, text: text.slice(0, 300), href: adminHref })) });
}

export async function notify(userIds: string[], type: string, text: string, href: string) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (ids.length) await db.notification.createMany({ data: ids.map((userId) => ({ userId, type, text: text.slice(0, 300), href })) });
}

export const personSelect = { id: true, name: true, username: true, avatarId: true } as const;

export const eventCardInclude = {
  city: { select: { slug: true, name: true, timezone: true } },
  venue: { select: { slug: true, name: true, category: true } },
  organizer: { select: { slug: true, name: true, verified: true } },
  artists: { select: { artist: { select: { slug: true, name: true } } }, take: 8 },
} satisfies Prisma.EventInclude;
export type EventWithCard = Prisma.EventGetPayload<{ include: typeof eventCardInclude }>;

export async function rsvpCounts(eventIds: string[]) {
  const out = new Map<string, { going: number; interested: number }>();
  if (!eventIds.length) return out;
  const rows = await db.eventRsvp.groupBy({
    by: ["eventId", "status"],
    where: { eventId: { in: eventIds }, status: { in: ["GOING", "INTERESTED"] } },
    _count: { _all: true },
  });
  for (const id of eventIds) out.set(id, { going: 0, interested: 0 });
  for (const r of rows) {
    const c = out.get(r.eventId)!;
    if (r.status === "GOING") c.going = r._count._all;
    else c.interested = r._count._all;
  }
  return out;
}

export function sourceBadge(e: { sourceKey: string | null; attribution: string }) {
  return e.sourceKey ? { kind: "imported" as const, label: e.attribution || `Imported from ${e.sourceKey}` } : { kind: "user" as const, label: "User-submitted" };
}

export function eventCard(e: EventWithCard, counts?: { going: number; interested: number }, extra: Record<string, unknown> = {}) {
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    category: e.category,
    genres: e.genres,
    longRunning: longRunning(e), allDay: isAllDay(e), timeNotGiven: timeNotGiven(e), startsAt: e.startsAt,
    endsAt: e.endsAt,
    timezone: e.timezone,
    city: e.city ? { slug: e.city.slug, name: e.city.name } : null,
    venue: e.venue ? { slug: e.venue.slug, name: e.venue.name, category: e.venue.category } : null,
    venueName: e.venue?.name || e.venueName,
    address: e.address,
    isFree: e.isFree,
    priceMinCents: e.priceMinCents,
    priceMaxCents: e.priceMaxCents,
    currency: e.currency,
    imageUrl: e.imageUrl,
    isAdult: e.isAdult,
    status: e.status,
    visibility: e.visibility,
    recurrence: e.recurrence,
    organizer: e.organizer,
    artists: e.artists.map((a) => a.artist),
    source: sourceBadge(e),
    counts: counts ?? { going: 0, interested: 0 },
    ...extra,
  };
}

export const isAdminUser = (u: User | null) => can(u, "listings.manage");
