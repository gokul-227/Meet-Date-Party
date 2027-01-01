// The picture of the event, place, group or plan a notification is about.
import { db } from "@/lib/db";
import { communityCover, eventCover, outingCover, venueCover } from "@/lib/media/covers";

const target = (href: string) => /^\/(events|venues|communities|outings)\/([A-Za-z0-9_-]+)/.exec(href);

export async function withPictures<T extends { href: string }>(rows: T[]): Promise<(T & { image?: string })[]> {
  const keys = (kind: string) => [...new Set(rows.flatMap((n) => { const m = target(n.href); return m?.[1] === kind ? [m[2]] : []; }))];
  const [events, venues, groups, plans] = [keys("events"), keys("venues"), keys("communities"), keys("outings")];
  const card = { slug: true, title: true, category: true, imageUrl: true } as const;
  const [e, v, c, o] = await Promise.all([
    events.length ? db.event.findMany({ where: { slug: { in: events } }, select: card }) : [],
    venues.length ? db.venue.findMany({ where: { slug: { in: venues } }, select: { slug: true, name: true, category: true, imageUrl: true } }) : [],
    groups.length ? db.community.findMany({ where: { slug: { in: groups } }, select: { slug: true, category: true } }) : [],
    plans.length ? db.outing.findMany({ where: { id: { in: plans } }, select: { id: true, event: { select: card } } }) : [],
  ]);
  const pics = new Map<string, string>([
    ...e.map((x) => ["events/" + x.slug, eventCover(x).src] as const),
    ...v.map((x) => ["venues/" + x.slug, venueCover(x).src] as const),
    ...c.map((x) => ["communities/" + x.slug, communityCover(x).src] as const),
    ...o.map((x) => ["outings/" + x.id, (x.event ? eventCover(x.event) : outingCover(x)).src] as const),
  ]);
  return rows.map((n) => {
    const m = target(n.href);
    const image = m ? pics.get(`${m[1]}/${m[2]}`) : undefined;
    return image ? { ...n, image } : n;
  });
}
