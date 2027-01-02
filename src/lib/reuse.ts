// Which listings may leave our own pages: Event structured data for search engines, the public city calendars
// (/calendar/<city>.ics) and the embeddable "This week in <city>" widget (/embed/<city>). Our pages show every
// public listing with its credit line; copying a listing into someone else's product (Google's event results, a
// calendar app, another website) is a further use, so it is allowed only when:
//   - nobody imported it (a member or organizer created it here: sourceKey is null), or
//   - a member connected the calendar themselves (DataSource.ownerId is set: their own events), or
//   - staff recorded that the source's licence allows commercial reuse (DataSource.commercialUse = "ALLOWED",
//     see docs/data-sources/DATA_SOURCE_REGISTER.md). UNVERIFIED and RESTRICTED sources stay on our pages only.
// It also keeps only real, physical events: public, published, not 18+, with a venue or an address.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { memoPublic } from "@/lib/ttl-cache";

export type SourceReuse = { commercialUse: string; ownerId: string | null } | null | undefined;

/** May this listing be copied outside our pages? `source` is its DataSource row (null when the row is missing). */
export function reuseAllowed(e: { sourceKey: string | null; source?: SourceReuse }): boolean {
  if (!e.sourceKey) return true;
  const s = e.source;
  return !!s && (s.commercialUse === "ALLOWED" || !!s.ownerId);
}

export type ReusableSource = { key: string; name: string; attribution: string; license: string };

const loadSources = memoPublic(async (): Promise<ReusableSource[]> =>
  db.dataSource.findMany({
    where: { entity: "EVENT", OR: [{ commercialUse: "ALLOWED" }, { ownerId: { not: null } }] },
    select: { key: true, name: true, attribution: true, license: true },
  }), 10 * 60_000, 1);

/** The sources whose events may be reused, with their credit lines (cached 10 minutes). */
export const reusableSources = () => loadSources("all");

/**
 * Share-alike licences (ODbL, CC BY-SA): a copy of the data has to be offered under the same licence. Their listings
 * may be shown with the credit line (our pages, the widget, one event in search results), but they stay out of the
 * calendar files, which are a copy of the data itself (docs/data-sources/DATA_LICENSE_MATRIX.md, rule 2).
 */
export const shareAlike = (license: string) => /odbl|by-sa|share[\s-]?alike|\bsa\b/i.test(license);

/** Prisma filter: the event was created here or comes from a reusable source. */
export const reusableEventWhere = (keys: string[]): Prisma.EventWhereInput => ({
  OR: [{ sourceKey: null }, { sourceKey: { in: keys } }],
});

/** Public, published, not 18+, not over, and at a real place (venue, venue name or address). */
export const physicalPublicEventWhere = (now: Date): Prisma.EventWhereInput => ({
  visibility: "PUBLIC",
  status: "PUBLISHED",
  isAdult: false,
  title: { not: "" },
  NOT: { venue: { adultOnly: true } },
  schedule: { effectiveEnd: { gt: now } },
  AND: [{ OR: [{ venueId: { not: null } }, { venueName: { not: "" } }, { address: { not: "" } }] }],
});
