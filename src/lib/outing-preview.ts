// What a signed-out visitor may see of an outing (page /outings/<id>, share card /og/outing/<id>): only open, public
// outings for public events, and never a person: no host, no members, no names.
import { cache } from "react";
import { db } from "@/lib/db";

export const loadOutingPreview = cache(async (id: string) => {
  if (!/^[\w-]{1,100}$/.test(id)) return null;
  const o = await db.outing.findFirst({
    where: {
      id,
      visibility: "PUBLIC",
      status: { in: ["OPEN", "FULL"] },
      startsAt: { gte: new Date(Date.now() - 3 * 3600_000) },
      host: { suspended: false, deletedAt: null },
      AND: [
        { OR: [{ eventId: null }, { event: { status: "PUBLISHED", visibility: "PUBLIC", isAdult: false } }] },
        { OR: [{ venueId: null }, { venue: { status: "ACTIVE", adultOnly: false } }] },
      ],
    },
    select: {
      id: true, title: true, description: true, startsAt: true, status: true, maxSize: true, kind: true,
      city: { select: { slug: true, name: true, timezone: true } },
      event: { select: { slug: true, title: true, category: true } },
      venue: { select: { slug: true, name: true } },
      _count: { select: { members: { where: { status: "ACCEPTED" } } } },
    },
  });
  if (!o) return null;
  const { _count, ...rest } = o;
  return { ...rest, places: Math.max(0, o.maxSize - 1 - _count.members) };
});
export type OutingPreview = NonNullable<Awaited<ReturnType<typeof loadOutingPreview>>>;

export const outingWhen = (o: Pick<OutingPreview, "startsAt" | "city">) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: o.city.timezone }).format(o.startsAt);
