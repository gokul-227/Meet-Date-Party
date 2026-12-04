// Duplicate review actions. Merge keeps the primary, repoints Outing / EventRsvp / SavedItem references from
// the duplicate, hides the duplicate (venue HIDDEN, event REJECTED) and marks the candidate MERGED.
import { db } from "@/lib/db";

export async function mergeDuplicate(candidateId: string) {
  return db.$transaction(async (tx) => {
    const c = await tx.duplicateCandidate.findUnique({ where: { id: candidateId } });
    if (!c) throw new Error("NOT_FOUND");
    if (c.status !== "OPEN") throw new Error("NOT_OPEN");
    const { primaryId: keep, duplicateId: drop } = c;
    const moved = { outings: 0, rsvps: 0, saved: 0, events: 0 };
    const type = c.entityType === "VENUE" ? "VENUE" : "EVENT";
    // SavedItem is unique per (user, type, target): drop the duplicate's rows where the user already saved the primary.
    const keepers = await tx.savedItem.findMany({ where: { targetType: type, targetId: keep }, select: { userId: true } });
    await tx.savedItem.deleteMany({ where: { targetType: type, targetId: drop, userId: { in: keepers.map((k) => k.userId) } } });
    moved.saved = (await tx.savedItem.updateMany({ where: { targetType: type, targetId: drop }, data: { targetId: keep } })).count;
    if (type === "VENUE") {
      moved.outings = (await tx.outing.updateMany({ where: { venueId: drop }, data: { venueId: keep } })).count;
      moved.events = (await tx.event.updateMany({ where: { venueId: drop }, data: { venueId: keep } })).count;
      await tx.venue.update({ where: { id: drop }, data: { status: "HIDDEN" } });
    } else {
      moved.outings = (await tx.outing.updateMany({ where: { eventId: drop }, data: { eventId: keep } })).count;
      const existing = await tx.eventRsvp.findMany({ where: { eventId: keep }, select: { userId: true } });
      await tx.eventRsvp.deleteMany({ where: { eventId: drop, userId: { in: existing.map((r) => r.userId) } } });
      moved.rsvps = (await tx.eventRsvp.updateMany({ where: { eventId: drop }, data: { eventId: keep } })).count;
      await tx.event.update({ where: { id: drop }, data: { status: "REJECTED" } });
    }
    await tx.duplicateCandidate.update({ where: { id: c.id }, data: { status: "MERGED" } });
    // Any other open candidates pointing at the now-hidden duplicate are moot.
    await tx.duplicateCandidate.updateMany({ where: { entityType: c.entityType, status: "OPEN", OR: [{ primaryId: drop }, { duplicateId: drop }] }, data: { status: "DISMISSED" } });
    return { candidate: c, moved };
  });
}
