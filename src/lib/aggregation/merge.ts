// Duplicate review actions. Merge keeps the primary, moves everything members added to the duplicate (saves, outings,
// RSVPs, invitations, event posts, venue reviews), hides the duplicate (venue HIDDEN, event REJECTED) and marks the candidate MERGED.
import { db } from "@/lib/db";

/** Reason on candidates merged without a person; such an event returns when its source changes its title or time. */
export const EXACT_DUPLICATE = "same title, time and place";

export async function mergeDuplicate(candidateId: string) {
  return db.$transaction(async (tx) => {
    const c = await tx.duplicateCandidate.findUnique({ where: { id: candidateId } });
    if (!c) throw new Error("NOT_FOUND");
    if (c.status !== "OPEN") throw new Error("NOT_OPEN");
    const { primaryId: keep, duplicateId: drop } = c;
    const moved = { outings: 0, rsvps: 0, saved: 0, events: 0, reviews: 0, posts: 0, invites: 0 };
    const type = c.entityType === "VENUE" ? "VENUE" : "EVENT";
    // SavedItem is unique per (user, type, target): drop the duplicate's rows where the user already saved the primary.
    const keepers = await tx.savedItem.findMany({ where: { targetType: type, targetId: keep }, select: { userId: true } });
    await tx.savedItem.deleteMany({ where: { targetType: type, targetId: drop, userId: { in: keepers.map((k) => k.userId) } } });
    moved.saved = (await tx.savedItem.updateMany({ where: { targetType: type, targetId: drop }, data: { targetId: keep } })).count;
    if (type === "VENUE") {
      moved.outings = (await tx.outing.updateMany({ where: { venueId: drop }, data: { venueId: keep } })).count;
      moved.events = (await tx.event.updateMany({ where: { venueId: drop }, data: { venueId: keep } })).count;
      // One review per person and venue: someone who reviewed both keeps the review on the kept venue.
      const reviewed = await tx.venueReview.findMany({ where: { venueId: keep }, select: { userId: true } });
      moved.reviews = (await tx.venueReview.updateMany({ where: { venueId: drop, userId: { notIn: reviewed.map((r) => r.userId) } }, data: { venueId: keep } })).count;
      for (const venueId of moved.reviews ? [keep, drop] : []) {
        const a = await tx.venueReview.aggregate({ where: { venueId, removed: false }, _avg: { rating: true }, _count: { _all: true } });
        await tx.venue.update({ where: { id: venueId }, data: { ratingAvg: a._avg.rating ?? 0, ratingCount: a._count._all } });
      }
      await tx.venue.update({ where: { id: drop }, data: { status: "HIDDEN" } });
    } else {
      moved.outings = (await tx.outing.updateMany({ where: { eventId: drop }, data: { eventId: keep } })).count;
      const existing = await tx.eventRsvp.findMany({ where: { eventId: keep }, select: { userId: true } });
      await tx.eventRsvp.deleteMany({ where: { eventId: drop, userId: { in: existing.map((r) => r.userId) } } });
      moved.rsvps = (await tx.eventRsvp.updateMany({ where: { eventId: drop }, data: { eventId: keep } })).count;
      const invited = await tx.eventInvite.findMany({ where: { eventId: keep }, select: { userId: true } });
      moved.invites = (await tx.eventInvite.updateMany({ where: { eventId: drop, userId: { notIn: invited.map((i) => i.userId) } }, data: { eventId: keep } })).count;
      moved.posts = (await tx.post.updateMany({ where: { eventId: drop }, data: { eventId: keep } })).count;
      await tx.event.update({ where: { id: drop }, data: { status: "REJECTED" } });
    }
    await tx.duplicateCandidate.update({ where: { id: c.id }, data: { status: "MERGED" } });
    // Any other open candidates pointing at the now-hidden duplicate are moot.
    await tx.duplicateCandidate.updateMany({ where: { entityType: c.entityType, status: "OPEN", OR: [{ primaryId: drop }, { duplicateId: drop }] }, data: { status: "DISMISSED" } });
    return { candidate: c, moved };
  });
}

/**
 * Listings of one import with the same title, start and named place are one event to a visitor: sources list a show once
 * per ticket seller, or twice by mistake. Keeps the oldest and merges the rest. Events made by members are never touched.
 */
export async function mergeExactDuplicates(sourceKey: string, limit = 2000) {
  const groups = await db.$queryRaw<{ ids: string[] }[]>`
    SELECT array_agg("id" ORDER BY "createdAt", "id") AS ids
    FROM "Event"
    WHERE "sourceKey" = ${sourceKey} AND "createdById" IS NULL AND "status" = 'PUBLISHED' AND COALESCE("endsAt", "startsAt") > now()
      AND ("venueId" IS NOT NULL OR btrim("venueName") <> '')
    GROUP BY lower(btrim("title")), "startsAt", "cityId", COALESCE("venueId", lower(btrim("venueName")))
    HAVING count(*) > 1
    LIMIT ${limit}`;
  let merged = 0;
  for (const { ids: [keep, ...copies] } of groups)
    for (const drop of copies) {
      const key = { entityType: "EVENT" as const, primaryId: keep, duplicateId: drop };
      const open = { status: "OPEN" as const, score: 1, reason: EXACT_DUPLICATE };
      const known = await db.duplicateCandidate.findUnique({ where: { entityType_primaryId_duplicateId: key }, select: { status: true } });
      if (known?.status === "DISMISSED") continue; // staff decided these are two events
      const c = await db.duplicateCandidate.upsert({ where: { entityType_primaryId_duplicateId: key }, create: { ...key, ...open }, update: open, select: { id: true } });
      await mergeDuplicate(c.id);
      merged++;
    }
  return merged;
}

/** The same for sources that are switched off: no import will do it for them. */
export async function mergeSwitchedOffSources() {
  const off = await db.dataSource.findMany({ where: { enabled: false, ownerId: null, entity: { not: "GEO" } }, select: { key: true } });
  let merged = 0;
  for (const { key } of off) merged += await mergeExactDuplicates(key);
  return merged;
}
