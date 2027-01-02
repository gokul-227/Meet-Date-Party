// What a signed-out visitor may see of an outing (page /outings/<id>, share card /og/outing/<id>, the public list on
// /go-together): only open, public outings for public, non-adult events and venues. Invite-only outings never show.
// The only personal detail is the host's first name (the host made the outing public); never members, photos,
// surnames or usernames.
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { memoPublic } from "@/lib/ttl-cache";

/** Outings a visitor without an account may see: public, open or full, not over, for a public event or venue. */
export const publicOutingWhere = (now = new Date()): Prisma.OutingWhereInput => ({
  visibility: "PUBLIC",
  status: { in: ["OPEN", "FULL"] },
  startsAt: { gte: new Date(now.getTime() - 3 * 3600_000) },
  host: { suspended: false, deletedAt: null },
  AND: [
    { OR: [{ eventId: null }, { event: { status: "PUBLISHED", visibility: "PUBLIC", isAdult: false } }] },
    { OR: [{ venueId: null }, { venue: { status: "ACTIVE", adultOnly: false } }] },
  ],
});

export const loadOutingPreview = cache(async (id: string) => {
  if (!/^[\w-]{1,100}$/.test(id)) return null;
  const o = await db.outing.findFirst({
    where: { id, ...publicOutingWhere() },
    select: {
      id: true, title: true, description: true, startsAt: true, status: true, maxSize: true, kind: true,
      city: { select: { slug: true, name: true, timezone: true } },
      event: { select: { slug: true, title: true, category: true } },
      venue: { select: { slug: true, name: true } },
      host: { select: { name: true } },
      _count: { select: { members: { where: { status: "ACCEPTED" } } } },
    },
  });
  if (!o) return null;
  const { _count, host, ...rest } = o;
  return { ...rest, hostFirstName: firstName(host.name), places: Math.max(0, o.maxSize - 1 - _count.members) };
});
export type OutingPreview = NonNullable<Awaited<ReturnType<typeof loadOutingPreview>>>;

export const outingWhen = (o: Pick<OutingPreview, "startsAt" | "city">) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: o.city.timezone }).format(o.startsAt);

/**
 * First name only: the first word of the display name, up to 24 characters. Null when the name looks like an e-mail
 * address, a handle or a URL, or has no letters, so nothing that identifies the person more than a first name shows.
 */
export function firstName(name: string | null | undefined): string | null {
  const word = (name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!word || word.length > 24 || /[@/\\:]|\d{3}/.test(word) || !/^\p{L}/u.test(word)) return null;
  return word.replace(/[.,;!?]+$/, "");
}

/**
 * Open public outings, soonest first, for the /go-together page: facts only (no host, no members), cached for
 * 5 minutes. Only outings that still have a free place.
 */
const loadOpen = memoPublic(async () => {
  const rows = await db.outing.findMany({
    where: { ...publicOutingWhere(), status: "OPEN" },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: 6,
    select: {
      id: true, title: true, startsAt: true, maxSize: true,
      city: { select: { slug: true, name: true, timezone: true } },
      venue: { select: { name: true } },
      _count: { select: { members: { where: { status: "ACCEPTED" } } } },
    },
  });
  return rows
    .map(({ _count, ...o }) => ({ ...o, places: Math.max(0, o.maxSize - 1 - _count.members) }))
    .filter((o) => o.places > 0);
}, 5 * 60_000, 1);
export const openPublicOutings = () => loadOpen("all");
export type OpenOuting = Awaited<ReturnType<typeof openPublicOutings>>[number];
